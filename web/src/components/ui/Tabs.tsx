import React, { useState } from 'react';

export interface TabItem {
  key: string;
  label: string;
  content: React.ReactNode;
  disabled?: boolean;
}

export interface TabsProps {
  items: TabItem[];
  defaultActiveKey?: string;
  onChange?: (key: string) => void;
  className?: string;
}

export function Tabs({ items, defaultActiveKey, onChange, className = '' }: TabsProps) {
  const [activeKey, setActiveKey] = useState(defaultActiveKey || items[0]?.key);

  const handleChange = (key: string) => {
    setActiveKey(key);
    onChange?.(key);
  };

  const activeItem = items.find((item) => item.key === activeKey);

  return (
    <div className={className}>
      {/* Tab Headers */}
      <div className="border-b border-border">
        <div className="flex gap-1" role="tablist">
          {items.map((item) => (
            <button
              key={item.key}
              role="tab"
              aria-selected={activeKey === item.key}
              disabled={item.disabled}
              onClick={() => !item.disabled && handleChange(item.key)}
              className={`
                relative px-4 py-3 text-sm font-medium transition-colors
                ${activeKey === item.key
                  ? 'text-primary'
                  : 'text-muted-foreground hover:text-foreground'
                }
                ${item.disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
              `}
            >
              {item.label}
              {activeKey === item.key && (
                <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary rounded-full" />
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Tab Content */}
      <div className="mt-6" role="tabpanel">
        {activeItem?.content}
      </div>
    </div>
  );
}
