import './halo.css';

export default function Halo() {
  return (
    <svg className="halo" viewBox="-300 -300 600 600" aria-hidden="true" fill="none" stroke="currentColor">
      <circle r="224" strokeWidth="22" opacity=".08" />
      <circle r="236" opacity=".45" />
      <circle r="190" strokeWidth="2" />
      <circle r="181" opacity=".6" />
      <g className="halo-dial">
        <circle r="246" pathLength="360" strokeWidth="9" strokeDasharray=".23 1.77" />
        <circle r="202" pathLength="360" strokeWidth="6" strokeDasharray="48 5 1 5 1 30" />
        <circle r="260" pathLength="360" strokeDasharray="68 22" />
        {[0, 90, 180, 270].map(angle => (
          <g key={angle} transform={`rotate(${angle})`}>
            <path d="M0 -285 V-158 M-13 -260 0 -277 13 -260 0 -243Z" />
            <path d="M0 -269 6 -260 0 -251 -6 -260Z" fill="currentColor" />
          </g>
        ))}
      </g>
      <path opacity=".55" d="M-300 0H300 M0 -300V300 M-260 0 0 -260 260 0 0 260Z" />
      <path d="M-285 -175h20m-10 -10v20 M285 175h-20m10 -10v20 M240 -230h20m-10 -10v20 M-240 230h-20m10 -10v20" />
    </svg>
  );
}
