// Etched signs used on the ticket, the film controls and the action strip.
const marks={
  coat:'M8 3 3 6 1 13l4 2 2-4-1 10h12l-1-10 2 4 4-2-2-7-5-3-4 6zM8 3l-1 5 5 3 5-3-1-5M12 9v12',
  ledger:'M5 3h15v18H5z M8 3v18M3 7h3m-3 5h3m-3 5h3m6-10h5m-5 4h4M14 3v3l2-1 2 1V3',
  compass:'M12 1v3m0 16v3M1 12h3m16 0h3M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM16 8l-2.5 5.5L8 16l2.5-5.5Z',
  lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3m-2-8h4',
  infinity:'M12 12C9 8 7 5 4 8s-2 9 2 9c5 0 8-13 14-9 4 3 2 9-2 9-2 0-4-2-6-5Z',
  settings:'M9 4l1-2h4l1 2 2 1 2-.2 2 3.4-1.5 1.7v4.2l1.5 1.7-2 3.4-2-.2-2 1-1 2h-4l-1-2-2-1-2 .2-2-3.4 1.5-1.7V10L3 8.2l2-3.4L7 5ZM16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z',
  sound:'M3 9h4l5-5v16l-5-5H3Zm13 0q3 3 0 6m3-9q6 6 0 12',
  mute:'M3 9h4l5-5v16l-5-5H3Zm13 0 6 6m0-6-6 6',
  pause:'M9 5v14m6-14v14',
  play:'M7 4v16l12-8Z',
  skip:'M4 5v14l11-7ZM19 5v14',
  replay:'M3 4v6h6M3 10a9 9 0 1 1 2 8',
  arrow:'M3 12h18l-6-6m6 6-6 6',
  close:'M5 5l14 14M5 19 19 5',
  Q:'M8 7l8 10-4 3L4 10Zm-3 4-2-3 3-2 2 2M11 5q4-1 5 4m-4-7q7-1 8 7M7 15q-6 6 2 5',
  X:'M12 7C9 4 6 4 2 5v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 2v13m4-11 3-1m-3 4 3-1M5 8l4 1m-4 2 4 1',
  T:'M3 5h18v14H3ZM3 6l9 7 9-7M3 18l6-6m6 0 6 6',
  G:'M2 8h18l-4-4M22 16H4l4 4',
  V:'M3 13h18v8H3ZM9 13v8m6-8v8M3 10Q10-3 19 8m-5 1 6 .2-.2-5',
  R:'M4 4h16v16H4zm4 8h8m-4-4v8',
  F:'M2 5v14l10-7zm10 0v14l10-7Z',
  group:'M15 8a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM6 20v-2a6 6 0 0 1 12 0v2ZM18 6a3 3 0 0 1 0 6q4 1 4 6M6 6a3 3 0 0 0 0 6q-4 1-4 6'
};
export type MarkName=keyof typeof marks;
export function Mark({name,size=21}:{name:MarkName;size?:number}){
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={name==='pause'?3:1.6} strokeLinejoin="round" strokeLinecap="round"><path d={marks[name]}/></svg>
}

export function Crest(){
  return <svg aria-hidden="true" width="65" height="37" viewBox="0 0 78 44" stroke="currentColor" fill="none" strokeWidth="1.6">
    <circle cx="39" cy="21" r="17.5"/><circle cx="39" cy="21" r="14" strokeDasharray="1 3"/>
    <path d="M22 16H2l5 5h14M22 25H10l5 5h9M56 16h20l-5 5H57m-1 4h12l-5 5h-9M31 40l5-9m11 9-5-9M31 36h16M33 10h12l3 5v14H30V15zm-3 10h18M39 11v9"/>
    <path d="M33 25h3m6 0h3M32 8h14M39 0v5" strokeWidth="2.7"/>
  </svg>
}

export function Portrait({index}:{index:number}){
  return <span aria-hidden="true" className="ns-face" style={{
    backgroundPosition:(index%2?'100%':'0%')+' '+(index>=2?'100%':'0%')
  }}/>
}
