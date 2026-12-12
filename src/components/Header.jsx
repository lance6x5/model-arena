const NAV = [
  ['/', 'Arena'],
  ['/history', 'History'],
  ['/leaderboard', 'Leaderboard'],
  ['/prompts', 'Prompts'],
  ['/settings', 'Keys & settings'],
  ['/data', 'Your data'],
  ['/about', 'About'],
];

export default function Header({ route }) {
  const base = import.meta.env.BASE_URL;
  return (
    <header className="app-header">
      <div className="header-inner">
        <a className="brand" href="#/" aria-label="Duelbench home">
          <img src={`${base}mark.svg`} alt="" width="40" height="40" />
          <span className="brand-text">
            <span className="brand-name">Duelbench</span>
            <span className="brand-tagline">Same prompt. Every model. You judge.</span>
          </span>
        </a>
        <nav aria-label="Main" className="nav-wrap">
          <ul className="nav">
            {NAV.map(([path, label]) => (
              <li key={path}>
                <a href={`#${path}`} aria-current={route === path || (path === '/' && !NAV.some(([p]) => p === route)) ? 'page' : undefined}>
                  {label}
                </a>
              </li>
            ))}
            <li>
              <a href={`${base}cost-calculator/`}>Cost calculator</a>
            </li>
          </ul>
        </nav>
      </div>
      <div className="board-edge" aria-hidden="true" />
    </header>
  );
}
