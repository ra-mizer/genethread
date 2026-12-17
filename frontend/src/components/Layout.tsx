import { useEffect, useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { BookOpen, FileText, FolderOpen, GitCompareArrows, Layers, Menu, Network, X } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { useNow } from '../lib/hooks'

function SideSection({ icon, to, label, subs }: {
  icon: ReactNode; to: string; label: ReactNode; subs: { to: string; label: string }[]
}) {
  return (
    <div className="mb-5 text-center">
      <NavLink
        to={to}
        end
        className={({ isActive }) =>
          `inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded transition-colors link-caps font-bold text-[15px] text-gt-purple/85 hover:bg-tile-spread hover:text-gt-purple ${isActive ? 'bg-tile-spread text-gt-purple' : ''}`
        }
      >
        <span aria-hidden className="opacity-70">{icon}</span>
        {/* tight leading so a wrapped label reads as one link */}
        <span className="leading-[1.1]">{label}</span>
      </NavLink>
      {subs.map((s) => (
        <Link key={s.to} to={s.to}
          className="block mx-auto w-fit px-2 py-1 rounded link-caps text-[13px] leading-[1.15] text-gt-gray hover:bg-gt-sky/50 hover:text-gt-blue transition-colors">
          + {s.label}
        </Link>
      ))}
    </div>
  )
}

function Sidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { logout } = useAuth()
  const navigate = useNavigate()
  const ic = 'w-4 h-4'
  return (
    <nav id="main-menu" aria-label="Main menu"
      className={`no-print bg-white flex flex-col pb-10 overflow-y-auto
        fixed inset-y-0 left-0 z-40 w-[270px] max-w-[85vw] shadow-2xl transition-transform duration-200
        ${open ? 'translate-x-0' : '-translate-x-full'}
        md:static md:z-auto md:w-[250px] md:max-w-none md:shrink-0 md:shadow-none md:translate-x-0 md:transition-none`}>
      <button onClick={onClose} aria-label="Close menu"
        className="md:hidden absolute right-2 top-2 p-2 text-gt-gray hover:text-gt-blue"><X className="w-6 h-6" /></button>
      <Link to="/" aria-label="GeneThread home" className="block px-2 pt-12 pb-6 md:pt-14 md:pb-10">
        <img src="/logo.png" alt="GeneThread" className="w-[190px] md:w-[226px] mx-auto" />
      </Link>
      <h2 className="hdr text-center text-gt-blue text-[24px] underline underline-offset-4 decoration-2 mb-5">Menu</h2>
      <SideSection icon={<Layers className={ic} />} to="/spreads" label="Spread Catalog"
        subs={[{ to: '/spreads/new', label: 'New Spread' }]} />
      <SideSection icon={<FileText className={ic} />} to="/notes" label="Notes"
        subs={[{ to: '/notes?new=1', label: 'New Note' }]} />
      <SideSection icon={<BookOpen className={ic} />} to="/sequences" label={<>Sequence<br />Library</>}
        subs={[{ to: '/sequences?upload=1', label: 'Upload Sequence' }]} />
      <SideSection icon={<GitCompareArrows className={ic} />} to="/comparisons" label={<>Comparison<br />Catalog</>}
        subs={[{ to: '/comparisons/new', label: 'Create New Comparison' }]} />
      <SideSection icon={<FolderOpen className={ic} />} to="/cases" label="Case Catalog"
        subs={[{ to: '/cases?upload=1', label: 'Upload Case File' }]} />
      <SideSection icon={<Network className={ic} />} to="/trees" label="Tree Library"
        subs={[{ to: '/trees?new=1', label: 'New Tree' }, { to: '/trees?open=1', label: 'Open Tree' }]} />
      <div className="mt-auto pt-10 flex flex-col items-center gap-0.5 text-[16px]">
        <Link to="/settings" className="hover:text-gt-blue px-2">User Settings</Link>
        <Link to="/help" className="hover:text-gt-blue px-2">Help</Link>
        <button className="hover:text-gt-blue px-2" onClick={async () => { await logout(); navigate('/login') }}>
          Log Out
        </button>
      </div>
    </nav>
  )
}

function Header({ onMenu }: { onMenu: () => void }) {
  const { user } = useAuth()
  const now = useNow()
  const date = now.toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric' })
  const time = now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
  return (
    <header className="no-print min-h-[52px] md:h-[58px] flex items-center justify-between gap-3 px-1 md:pl-6 md:pr-7 shrink-0">
      <div className="flex items-center gap-2 min-w-0">
        <button onClick={onMenu} aria-label="Open menu" aria-controls="main-menu"
          className="md:hidden p-2 -ml-1 text-gt-gray hover:text-gt-blue"><Menu className="w-6 h-6" /></button>
        <Link to="/" className="md:hidden shrink-0" aria-label="GeneThread home">
          <img src="/logo.png" alt="" className="h-7 w-auto" />
        </Link>
        <p className="hdr text-[15px] md:text-[19px] tracking-[0.1em] text-gt-gray truncate hidden sm:block">
          Welcome, {user?.first_name || user?.username}!
        </p>
      </div>
      <p className="font-header text-[14px] md:text-[19px] tracking-wide text-gt-gray whitespace-nowrap">
        <span className="hidden lg:inline mr-8">Today is {date}</span>
        <span className="lg:hidden mr-3">{date}</span>
        <span><span className="hidden lg:inline">It is </span>{time}</span>
      </p>
    </header>
  )
}

function Footer() {
  const { user } = useAuth()
  const year = new Date().getFullYear()
  const email = user?.support_email ?? 'support@genethread.local'
  return (
    <footer className="no-print min-h-[28px] bg-gt-footer text-white text-[11px] md:text-[12.5px] link-caps tracking-[0.1em] md:tracking-[0.14em] flex flex-wrap items-center justify-center gap-x-6 gap-y-0.5 py-1 md:py-0 px-3 md:px-8 shrink-0">
      <span className="hidden md:block flex-1" />
      <span className="text-center">© {year} GeneThread<span className="hidden sm:inline"> · Forensic Genetic Intelligence</span></span>
      <span className="md:flex-1 flex justify-end gap-6 md:gap-16">
        <a href={`mailto:${email}?subject=GeneThread%20support`} className="hover:text-gt-sky">Support</a>
        <a href="/admin/" className="hover:text-gt-sky">Admin Login</a>
      </span>
    </footer>
  )
}

export default function Layout({ children }: { children: ReactNode }) {
  // The mobile drawer is open only on the page where it was opened, so navigating closes it.
  const location = useLocation()
  const here = location.pathname + location.search
  const [openOn, setOpenOn] = useState<string | null>(null)
  const menuOpen = openOn === here
  const setMenuOpen = (open: boolean) => setOpenOn(open ? here : null)
  useEffect(() => {
    if (!menuOpen) return
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpenOn(null) }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [menuOpen])
  return (
    <div className="h-full flex flex-col">
      <div className="flex flex-1 min-h-0">
        <Sidebar open={menuOpen} onClose={() => setMenuOpen(false)} />
        {menuOpen && <div className="md:hidden fixed inset-0 z-30 bg-black/40" onClick={() => setMenuOpen(false)} aria-hidden="true" />}
        <div className="flex-1 min-w-0 flex flex-col px-2 sm:px-4 md:pl-6 md:pr-7">
          <Header onMenu={() => setMenuOpen(true)} />
          <main className="flex-1 min-h-0 bg-white overflow-auto flex flex-col">{children}</main>
        </div>
      </div>
      <div className="h-2 md:h-[17px] shrink-0" />
      <Footer />
    </div>
  )
}
