import s from './DropZone.module.css'
export default function Cubes() {
  return (
    <svg
      className={s.cubes}
      viewBox="0 0 360 112"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="glass" x1="0" y1="0" x2=".75" y2="1">
          <stop stopColor="currentColor" stopOpacity=".38" />
          <stop offset=".5" stopColor="currentColor" stopOpacity=".04" />
          <stop offset="1" stopColor="currentColor" stopOpacity=".2" />
        </linearGradient>
        <g
          id="peer"
          stroke="currentColor"
          strokeWidth="1.2"
          strokeLinejoin="round"
        >
          <path
            d="M0 -44 40 -22 40 22 0 44 -40 22 -40 -22Z"
            fill="url(#glass)"
          />
          <path
            d="M-40 -22 0 0 40 -22 0 -44Z"
            fill="currentColor"
            fillOpacity=".12"
          />
          <path d="M0 0V44" />
          <path
            d="M-40 22 0 0 40 22 M0 0V-44"
            opacity=".25"
            strokeDasharray="3 3"
          />
        </g>
      </defs>
      <use href="#peer" x="62" y="56" />
      <use href="#peer" x="298" y="56" />
      <path
        d="M102 56H258"
        stroke="currentColor"
        strokeDasharray="2 6"
        opacity=".4"
      />
      {[0, 1, 2, 3, 4].map((i) => (
        <rect
          key={i}
          x="103"
          y="53"
          width="6"
          height="6"
          rx="1"
          fill="currentColor"
          style={{ animationDelay: -i * 0.5 + 's' }}
        />
      ))}
    </svg>
  )
}
