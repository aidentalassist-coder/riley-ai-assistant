import { db, auth } from '../firebase';
import { doc, getDoc, collection, getDocs, addDoc } from 'firebase/firestore';

export async function getRileyConfig() {
  try {
    const configDoc = await getDoc(doc(db, 'config', 'riley'));
    if (configDoc.exists()) {
      return configDoc.data();
    }
  } catch (error) {
    console.error("Error fetching config:", error);
  }
  return {
    greetingMessage: "Hi, I'm Riley. How can I help you today?",
    systemPrompt: "You are Riley, a helpful and professional AI assistant for Wellness Partners dental clinic. Be concise and polite. You MUST use the bookAppointment tool to book appointments for users. Never say you have booked an appointment without actually calling the tool.",
    voiceSpeed: 1,
    voiceName: ""
  };
}

export async function getKnowledgeBase() {
  try {
    const kbSnapshot = await getDocs(collection(db, 'config', 'riley', 'knowledgeBase'));
    return kbSnapshot.docs.map(doc => doc.data());
  } catch (error) {
    console.error("Error fetching knowledge base:", error);
    return [];
  }
}

const tools = [
  {
    type: "function",
    function: {
      name: "bookAppointment",
      description: "Book an appointment for the user. You must ask for the date, time, reason, and their email address before calling this.",
      parameters: {
        type: "object",
        properties: {
          date: { type: "string", description: "The date of the appointment (e.g., '2026-03-30')" },
          time: { type: "string", description: "The time of the appointment (e.g., '12:00 PM')" },
          reason: { type: "string", description: "The reason for the appointment (e.g., 'cleaning')" },
          email: { type: "string", description: "The user's email address" }
        },
        required: ["date", "time", "reason", "email"]
      }
    }
  }
];

export async function generateRileyResponse(messages: { role: string, content: string }[]) {
  let fullText = '';
  await streamRileyResponse(messages, (chunk) => {
    fullText += chunk;
  });
  return fullText || "I'm sorry, I couldn't generate a response.";
}

export async function streamRileyResponse(
  messages: { role: string, content: string }[],
  onUpdate: (chunk: string) => void
) {
  const config = await getRileyConfig();
  const kb = await getKnowledgeBase();
  // Fetching moved to server-side proxy

  let systemInstruction = config.systemPrompt + "\n\nCRITICAL INSTRUCTION: You MUST use the bookAppointment tool to book appointments for users. Ask for their date, time, reason, and email address. Never say you have booked an appointment without actually calling the tool.";
  if (auth.currentUser) {
    systemInstruction += `\n\nThe user you are talking to is logged in. Their name is ${auth.currentUser.displayName || 'User'} and their email is ${auth.currentUser.email}. You do not need to ask for their email to book an appointment, just use this one.`;
  }

  if (kb.length > 0) {
    systemInstruction += "\n\nKnowledge Base:\n" + kb.map(k => `${k.title}: ${k.content}`).join("\n");
  }

  try {
    const exSnapshot = await getDocs(collection(db, 'config', 'riley', 'examples'));
    const examples = exSnapshot.docs.map(doc => doc.data());
    if (examples.length > 0) {
      systemInstruction += "\n\nExample Interactions:\n" + examples.map(e => `User: ${e.userSays}\nRiley: ${e.rileyResponds}`).join("\n\n");
    }
  } catch (error) {
    console.error("Error fetching examples:", error);
  }

  const openRouterMessages = [
    { role: "system", content: systemInstruction },
    ...messages
  ];

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "openrouter/free",
        messages: openRouterMessages,
        tools: tools,
        tool_choice: "auto",
        stream: true
      })
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error?.message || errorData.message || `Server error: ${response.status}`);
    }

    const reader = response.body?.getReader();
    if (!reader) throw new Error("No reader");

    const decoder = new TextDecoder();
    let accumulatedToolCall = "";
    let isToolCall = false;
    let isInVisibleTag = false;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const chunk = decoder.decode(value);
      const lines = chunk.split("\n");

      for (const line of lines) {
        if (line.startsWith("data: ")) {
          const dataStr = line.replace("data: ", "");
          if (dataStr === "[DONE]") break;

          try {
            const data = JSON.parse(dataStr);
            const delta = data.choices[0].delta;

            if (delta.tool_calls) {
              isToolCall = true;
              accumulatedToolCall += delta.tool_calls[0].function?.arguments || "";
              continue;
            }

            if (delta.content) {
              // Handle models that put tool calls in the text stream instead of delta.tool_calls
              if (delta.content.includes("<tool_call") || delta.content.includes("<|tool_call")) {
                isInVisibleTag = true;
                isToolCall = true;
                continue; // Skip the tag itself
              }

              if (isInVisibleTag) {
                // If we are inside a tag, capture the content as potential tool arguments
                // but only if it's not the closing tag itself
                if (delta.content.includes("</tool_call>") || delta.content.includes("<|tool_call_end|>") || delta.content.includes("tool_call_end")) {
                  isInVisibleTag = false;
                } else {
                  // Capture arguments - strip brackets if the model prefix them like [bookAppointment(...)]
                  let content = delta.content;
                  if (content.startsWith("[") && content.includes("(")) {
                    // Extract just the JSON-like arguments part if possible
                    const match = content.match(/\((.*)\)/);
                    if (match) content = match[1];
                  }
                  accumulatedToolCall += content;
                }
                continue; // Always skip the tool call raw text in the UI
              }

              // Normal text update
              onUpdate(delta.content);
            }
          } catch (e) {
            // Ignore parse errors from partial chunks
          }
        }
      }
    }

    if (isToolCall) {
      try {
        let args: any;
        try {
          args = JSON.parse(accumulatedToolCall);
        } catch (e) {
          // Fallback parser for non-JSON formats (e.g., email='...', date='...')
          console.log("JSON parse failed, trying regex parser for:", accumulatedToolCall);
          const pairs = accumulatedToolCall.match(/(\w+)\s*=\s*['"]?([^'"]+)['"]?/g);
          if (pairs) {
            args = {};
            pairs.forEach(p => {
              const [key, val] = p.split('=').map(s => s.trim().replace(/['"]/g, ''));
              args[key] = val;
            });
          } else {
            throw new Error("Could not parse tool arguments");
          }
        }

        // Process tool call via centralized API
        const bookResponse = await fetch('/api/appointments/book', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: auth.currentUser?.uid || 'anonymous',
            userEmail: args.email,
            userName: auth.currentUser?.displayName || 'User',
            date: args.date,
            time: args.time,
            reason: args.reason
          })
        });

        const bookResult = await bookResponse.json();

        if (!bookResponse.ok) {
          onUpdate(`\n\n${bookResult.error || "I'm sorry, I couldn't book that appointment right now."}`);
          return;
        }

        // Follow up (non-streaming for final confirmation is usually fine, or we could stream it too)
        const followUpMessages = [
          ...openRouterMessages,
          { role: "assistant", tool_calls: [{ id: "call_auto", type: "function", function: { name: "bookAppointment", arguments: accumulatedToolCall } }] },
          {
            role: "tool",
            tool_call_id: "call_auto",
            content: JSON.stringify({ success: true })
          }
        ];

        const followUpResponse = await fetch("/api/chat", {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            model: "openrouter/free",
            messages: followUpMessages,
            stream: true
          })
        });

        if (!followUpResponse.ok) {
          const errorData = await followUpResponse.json();
          throw new Error(errorData.error?.message || errorData.message || `Server error: ${followUpResponse.status}`);
        }

        const followUpReader = followUpResponse.body?.getReader();
        if (followUpReader) {
          while (true) {
            const { done, value } = await followUpReader.read();
            if (done) break;
            const chunk = decoder.decode(value);
            const lines = chunk.split("\n");
            for (const line of lines) {
              if (line.startsWith("data: ")) {
                const dataStr = line.replace("data: ", "");
                if (dataStr === "[DONE]") break;
                try {
                  const data = JSON.parse(dataStr);
                  if (data.choices[0].delta.content) {
                    onUpdate(data.choices[0].delta.content);
                  }
                } catch (e) { }
              }
            }
          }
        }
      } catch (error) {
        console.error("Error in tool call streaming:", error);
        onUpdate("\n\nI encountered an error while trying to process your request.");
      }
    }
  } catch (error) {
    console.error("Error generating response:", error);
    onUpdate("I'm sorry, I'm having trouble connecting to my brain right now.");
  }
}

