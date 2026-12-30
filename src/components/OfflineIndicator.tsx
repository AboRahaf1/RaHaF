import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../lib/hooks';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      className="no-print fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/90 px-3.5 py-2 text-xs font-medium text-amber-900 dark:text-amber-100"
      dir="rtl"
    >
      <WifiOff className="h-4 w-4 text-amber-600 dark:text-amber-400" />
      <span>وضع عدم الاتصال — يتم الحفظ محلياً والمزامنة تلقائياً عند عودة الإنترنت</span>
    </div>
  );
};
