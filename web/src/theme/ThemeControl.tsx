import { useTheme, type ThemeMode } from './ThemeProvider';

const OPTIONS: { value: ThemeMode; label: string }[] = [
  { value: 'system', label: '系统' },
  { value: 'light', label: '浅色' },
  { value: 'dark', label: '深色' },
];

export function ThemeControl({ block = false }: { block?: boolean }) {
  const { mode, setMode } = useTheme();
  return (
    <div
      className={`ef-seg theme-control${block ? ' is-block' : ''}`}
      role="radiogroup"
      aria-label="主题模式"
    >
      {OPTIONS.map((option) => (
        <label key={option.value}>
          <input
            type="radio"
            name="theme-mode"
            value={option.value}
            checked={mode === option.value}
            onChange={() => setMode(option.value)}
          />
          <span>{option.label}</span>
        </label>
      ))}
    </div>
  );
}
