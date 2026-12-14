export default function UnreadBadge({ count, className }) {
  return (
    <span className={`min-w-4 h-4 px-1 rounded-full bg-crimson-600 text-white text-[9px] font-black leading-4 text-center ${className}`}>
      {count > 99 ? '99+' : count}
    </span>
  );
}
