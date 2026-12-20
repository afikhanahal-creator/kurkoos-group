/* Two marks taken from the logo: the towers while something loads, the two rings where there is nothing yet */
export const Towers = ({ label = 'טוען' }) => (
  <svg className="towers" viewBox="22 10 40 68" role="status" aria-label={label}>
    <rect x="23" y="32" width="5" height="44" />
    <rect x="34" y="12" width="8" height="64" className="towers__red" />
    <rect x="46" y="22" width="6" height="54" />
    <rect x="56" y="42" width="4" height="34" />
  </svg>
)
export const Rings = () => (
  <svg className="rings" viewBox="0 0 92 56" aria-hidden>
    <circle cx="32" cy="28" r="23" />
    <circle cx="60" cy="28" r="23" />
  </svg>
)
