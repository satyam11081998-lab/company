// Decorative, server-rendered skyline. The greeting and the sky share the same clock.
const skies = {
  morning:   { sun: '#ffb449', wash: '#ffcb84', stone: '#ecb47e', shadow: '#ae684e', trees: '#527474' },
  afternoon: { sun: '#ffca50', wash: '#fce3a4', stone: '#eab780', shadow: '#a9694d', trees: '#38766f' },
  evening:   { sun: '#fc7951', wash: '#ffad84', stone: '#eb9c72', shadow: '#994e50', trees: '#48546a' },
  night:     { sun: '#ffce7e', wash: '#8f9edb', stone: '#d79261', shadow: '#794e57', trees: '#3b5273' },
};

function Tree({ x, size }: { x: number; size: number }) {
  return (
    <g transform={'translate(' + x + ' 106) scale(' + size + ')'}>
      <path fill="currentColor" d="M-13-10q-7-8 2-13 2-8 10-8 10-5 13 7 9 3 4 11Q12-4 1-7q-9 3-14-3Z" />
      <path fill="#152e48" opacity=".48" d="M-15-13q8 4 13-1l3 3q12-1 16-9 4 11-10 13l-6 1v7h-2v-7q-10 1-14-7Z" />
      <path fill="none" stroke="#203952" strokeWidth="1.2" d="M0 0v-16m0 8 7-7m-7 5-7-7" />
    </g>
  );
}

function Gate() {
  return (
    <g transform="translate(306 106)">
      <path fill="var(--shade)" d="M-27 0v-12h2v-44l7-5h36l8 4v45h2V0H11v-31a11 12 0 0 0-22 0V0Z" />
      <path fill="var(--stone)" d="M-23 0v-53h46V0H13v-32a13 14 0 0 0-26 0V0Z" />
      <path fill="#ffe1a4" d="M-24-51H23v2h-46v34h-1Zm10 35v-16a14 15 0 0 1 28 0v16h-1v-16a13 14 0 0 0-26 0v16Z" />
      <path fill="var(--stone)" d="M-23-60v-10h8v-4h30v4h8v10Z" />
      <path fill="var(--shade)" d="M-24-61h48l4 3v3h-56v-3Zm7-14h34v2h-34Zm10-4H7l-3 3h-8Z" />
      <path stroke="#ffdda0" strokeWidth="2" d="M-28-58h56m-54 4h52m-48-15h44M-26-13h14m24 0h14" />
      <path stroke="var(--shade)" d="M-26-50h52M-26-15h14m24 0h14M-26-33h12m28 0h12M-26-5h14m24 0h14" />
      <path fill="var(--shade)" d="M-9-66H9v3H-9ZM-20-28h4v9h-4zm36 0h4v9h-4z" />
      {[-18, 18].map(x => <circle key={x} cx={x} cy="-42" r="2.6" fill="var(--shade)" />)}
      <path stroke="#572d35" opacity=".35" strokeWidth="1.4" d="M-23-53h46M-24-60h48M-28-1h16m24 0h16" />
    </g>
  );
}

export default function IndiaSkyline({ period }: { period: keyof typeof skies }) {
  const sky = skies[period];
  const night = period === 'night';
  const y = period === 'afternoon' || night ? 39 : period === 'morning' ? 57 : 68;
  return (
    <svg aria-hidden="true" focusable="false" className="india-sky" viewBox="0 0 470 122"
      style={{ '--stone': sky.stone, '--shade': sky.shadow } as React.CSSProperties}>
      <defs>
        <radialGradient id="india-wash">
          <stop stopColor={sky.wash} stopOpacity=".7" />
          <stop offset="1" stopColor={sky.wash} stopOpacity="0" />
        </radialGradient>
        <linearGradient id="india-line">
          <stop stopColor={sky.trees} stopOpacity="0" />
          <stop offset=".46" stopColor={sky.trees} />
          <stop offset="1" stopColor={sky.trees} />
        </linearGradient>
      </defs>
      <ellipse cx="260" cy="75" rx="207" ry="74" fill="url(#india-wash)" />
      <g transform={'translate(244 ' + y + ')'} fill={sky.sun}>
        {night ? <path d="M7-17a19 19 0 1 0 11 24A17 17 0 0 1 7-17Z" /> : <>
          <circle r="27" opacity=".15" /><circle r="22" />
          <path stroke="#fff3c9" opacity=".64" strokeWidth="2" d="M-32 6h20m17 7h31" />
        </>}
      </g>
      <g stroke="currentColor" fill="none" strokeLinecap="round" opacity=".68">
        {night ? <path d="M187 38h6m-3-3v6m172-16h6m-3-3v6m-91-10h4m-2-2v4m123 29h4m-2-2v4M143 57h4m-2-2v4" />
          : <path d="M147 33q5 0 7 4 1-5 6-6m9-7q4 0 6 3 1-4 5-5m-6 23q3-1 5 2 1-3 4-4m183-9q5-1 7 3 2-5 6-5" />}
      </g>
      <path fill="url(#india-line)" opacity=".24" d="M2 105v-2h41v-7h17V81h11v15h7V68h14v16h8V56h5v-4h5v4h6v23h6v-7h9v16h34v-5h36v-9h11v9h8V70h8v17h11V76h16v6h17V60h9v27h52V74h9V62h9v-4h5v23h7V48h12v35h4V70h11V54h7v29h10V72h10v25h8v8Z" />
      <path fill={sky.trees} opacity=".35" d="M16 106q64-24 107-16 61 10 103-1 28-9 68 7 45-1 59-9 67-10 95 19Z" />
      <g transform="translate(164 103)" fill={sky.shadow} opacity=".86">
        <path d="M-43 0v-22h6v-6h-1q1-5 5-6 4 1 5 6h-1v6h14v-13h-3v-3h36v3h-3v13h14v-6h-1q1-5 5-6 4 1 5 6h-1v6h6V0Z" />
        <path d="M-14-39a14 14 0 0 1 12-14l2-8 2 8a14 14 0 0 1 12 14Z" />
        <path stroke="#ffe0a2" strokeWidth="2" d="M-43-20h86m-57-14h28m-28 9h28" />
        <path stroke="#ffdc94" strokeWidth="1.6" strokeDasharray="2 3" d="M-12-30h25m-46 14h67m-67 4h67m-67 4h67" />
      </g>
      <g color={sky.trees}>
        <g opacity=".76">
          <Tree x={106} size={.67} /><Tree x={134} size={.48} /><Tree x={207} size={.66} />
          <Tree x={263} size={.81} /><Tree x={351} size={.72} /><Tree x={410} size={.75} />
        </g>
        <Gate />
        <Tree x={119} size={.48} /><Tree x={181} size={.37} /><Tree x={227} size={.48} />
        <Tree x={247} size={.57} /><Tree x={276} size={.37} /><Tree x={340} size={.48} />
        <Tree x={379} size={1.13} /><Tree x={401} size={.55} />
      </g>
      <path stroke="url(#india-line)" strokeWidth="1.6" d="M8 106h449m-243 4H95m145 0h100m-76 5h44m52-4h50" opacity=".7" />
    </svg>
  );
}
