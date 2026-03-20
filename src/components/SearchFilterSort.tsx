import React, { useState } from 'react';
import { Search, Filter, SortDesc, SortAsc, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface Option {
  label: string;
  value: string;
}

interface SearchFilterSortProps {
  onSearch: (term: string) => void;
  onFilter?: (value: string) => void;
  onSort: (sortBy: string, order: 'asc' | 'desc') => void;
  filterOptions?: Option[];
  sortOptions: Option[];
  placeholder?: string;
  defaultSort?: string;
  defaultOrder?: 'asc' | 'desc';
  currentFilter?: string;
}

export default function SearchFilterSort({
  onSearch,
  onFilter,
  onSort,
  filterOptions = [],
  sortOptions = [],
  placeholder = "Search...",
  defaultSort = "date",
  defaultOrder = "desc",
  currentFilter = "all"
}: SearchFilterSortProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState(defaultSort);
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>(defaultOrder);
  const [isExpanded, setIsExpanded] = useState(false);

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setSearchTerm(value);
    onSearch(value);
  };

  const handleSortChange = (newSortBy: string) => {
    setSortBy(newSortBy);
    onSort(newSortBy, sortOrder);
  };

  const toggleSortOrder = () => {
    const newOrder = sortOrder === 'asc' ? 'desc' : 'asc';
    setSortOrder(newOrder);
    onSort(sortBy, newOrder);
  };

  const clearSearch = () => {
    setSearchTerm('');
    onSearch('');
  };

  return (
    <div className="search-filter-container" style={{ marginBottom: '24px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <div style={{ display: 'flex', gap: '12px' }}>
        <div style={{ position: 'relative', flex: 1 }}>
          <Search 
            size={18} 
            style={{ position: 'absolute', left: '16px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} 
          />
          <input
            type="text"
            placeholder={placeholder}
            value={searchTerm}
            onChange={handleSearchChange}
            style={{ 
              width: '100%', 
              paddingLeft: '48px', 
              paddingRight: searchTerm ? '48px' : '16px',
              background: 'var(--glass-bg)',
              border: '1px solid var(--glass-border)',
              borderRadius: '16px'
            }}
          />
          {searchTerm && (
            <button 
              onClick={clearSearch}
              style={{ position: 'absolute', right: '16px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}
            >
              <X size={16} />
            </button>
          )}
        </div>
        
        <button 
          className="pill-btn ghost" 
          onClick={() => setIsExpanded(!isExpanded)}
          style={{ padding: '0 16px', borderRadius: '16px', background: isExpanded ? 'rgba(170, 255, 0, 0.1)' : 'var(--glass-bg)' }}
        >
          <Filter size={18} color={isExpanded ? 'var(--accent-primary)' : 'currentColor'} />
        </button>
      </div>

      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            style={{ overflow: 'hidden' }}
          >
            <div className="glass-card" style={{ padding: '20px', display: 'flex', flexWrap: 'wrap', gap: '20px', background: 'rgba(255,255,255,0.02)' }}>
              {filterOptions.length > 0 && onFilter && (
                <div style={{ flex: '1 1 200px' }}>
                  <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    Filter by Status
                  </label>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    {filterOptions.map(opt => (
                      <button
                        key={opt.value}
                        onClick={() => onFilter(opt.value)}
                        className={`status-badge ${currentFilter === opt.value ? 'active' : ''}`}
                        style={{ 
                          cursor: 'pointer',
                          background: currentFilter === opt.value ? 'var(--accent-primary)' : 'rgba(255,255,255,0.05)',
                          color: currentFilter === opt.value ? '#000' : 'var(--text-primary)',
                          border: currentFilter === opt.value ? '1px solid var(--accent-primary)' : '1px solid var(--glass-border)',
                          transition: 'all 0.2s'
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div style={{ flex: '1 1 200px' }}>
                <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Sort By
                </label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <select 
                    value={sortBy} 
                    onChange={(e) => handleSortChange(e.target.value)}
                    style={{ flex: 1, padding: '8px 12px', height: '38px' }}
                  >
                    {sortOptions.map(opt => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                  <button 
                    onClick={toggleSortOrder}
                    className="pill-btn ghost"
                    style={{ padding: '0 12px', height: '38px', borderRadius: '12px' }}
                    title={sortOrder === 'asc' ? 'Sort Ascending' : 'Sort Descending'}
                  >
                    {sortOrder === 'asc' ? <SortAsc size={18} /> : <SortDesc size={18} />}
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
