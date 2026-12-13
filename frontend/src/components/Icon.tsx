const icons = {
  arrow: <path d="M3 12h17m-7-7 7 7-7 7" />,
  diagonal: <path d="M5 19 19 5M6 5h13v13" />,
  down: <path d="M12 3v17m7-7-7 7-7-7" />,
  search: (
    <>
      <circle cx="10.6" cy="10.6" r="7.4" />
      <path d="m16 16 5 5" />
    </>
  ),
  cube: <path d="m12 1.5 9.4 5.3v10.4L12 22.5l-9.4-5.3V6.8zm0 10.6v10.4M2.6 6.8l9.4 5.3 9.4-5.3M7.3 4.2l9.4 5.3v4.1" />,
  car: <path d="m4 10 1.8-5a1.8 1.8 0 0 1 1.7-1h9a1.8 1.8 0 0 1 1.7 1l1.8 5m-16 0h16l2 3v6.6h-3.2V17H5.2v2.6H2V13zm0 0L1.5 9M20 10l2.5-1M5 13.5h2m10 0h2" />,
  sheet: <path d="M5 2h10l5 5v15H5zM14 2v6h6M9 12h7M9 16h5" />,
  menu: <path d="M2 6h20M2 12h20M2 18h20" />,
  close: <path d="m5 5 14 14M19 5 5 19" />,
}

export default function Icon({ name }: { name: keyof typeof icons }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      {icons[name]}
    </svg>
  )
}
