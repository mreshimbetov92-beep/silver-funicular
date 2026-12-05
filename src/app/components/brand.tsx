import { BookOpen } from 'lucide-react';
export default function Brand({ name, onClick }: { name: string; onClick?: () => void }) {
  return (
    <button type="button" className="brand" onClick={onClick} aria-label={`${name} bosh sahifa`}>
      <span className="brand-mark">
        <BookOpen size={24} />
        <span />
      </span>
      <span>
        {name}
        <span className="brand-dot">.</span>
      </span>
    </button>
  );
}
