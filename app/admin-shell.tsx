'use client';

import {useState} from 'react';
import Link from 'next/link';
import Image from 'next/image';
import academyLogo from './logo.png';
import {signOut} from 'next-auth/react';
import {ArrowUpRight,CalendarDays,ChevronRight,FileText,GraduationCap,LogOut,Menu,UserRoundPlus,Users,X} from 'lucide-react';

const sections=[
  ['Inscriptions','/modules/inscriptions',UserRoundPlus],
  ['Candidates','/candidates',Users],
  ['Formatrices','/modules/formatrices',GraduationCap],
  ['Emploi du temps','/seances',CalendarDays],
  ['Facturation','/modules/facturation',FileText],
] as const;

export default function AdminShell({children,active,adminName='Hanen AIB'}:{children:React.ReactNode;active:string;adminName?:string}){
  const[menuOpen,setMenuOpen]=useState(false);
  return <div className="shell"><aside className={`sidebar ${menuOpen?'open':''}`}><div className="brand"><div className="brand-logo-frame"><Image src={academyLogo} alt="Logo de l’Académie Internationale de Beauté" priority/></div><div><strong>AIB</strong><small>ACADÉMIE INTERNATIONALE DE BEAUTÉ</small></div><button className="mobile-close" onClick={()=>setMenuOpen(false)} aria-label="Fermer le menu"><X size={18}/></button></div><Link className="workspace" href="/#admin-management" onClick={()=>setMenuOpen(false)} aria-label="Ouvrir la gestion de l’académie"><span className="workspace-logo">A</span><span className="workspace-copy"><strong>Gestion de l’académie</strong><small>Administration · ouvrir</small></span><ArrowUpRight className="workspace-arrow" size={16}/></Link><nav className="primary-nav"><section className="nav-group"><h3>GESTION</h3>{sections.map(([label,href,Icon])=><Link key={href} href={href} onClick={()=>setMenuOpen(false)} className={`nav-item ${active===label?'selected':''}`}><Icon size={17} strokeWidth={1.7}/><span>{label}</span></Link>)}</section></nav><div className="sidebar-bottom"><div className="sidebar-user"><div className="avatar admin">{adminName.split(' ').slice(0,2).map(x=>x[0]).join('')}</div><div><strong>{adminName}</strong><small>Administratrice</small></div><button className="row-more" title="Se déconnecter" onClick={()=>void signOut({callbackUrl:'/connexion'})} aria-label="Se déconnecter"><LogOut size={17}/></button></div></div></aside><main className="main"><header className="topbar"><div className="top-left"><button className="mobile-menu" onClick={()=>setMenuOpen(true)} aria-label="Ouvrir le menu"><Menu/></button><div className="breadcrumb"><span>AIB</span><ChevronRight size={14}/><strong>{active}</strong></div></div><div className="top-actions"><div className="avatar admin top-avatar">{adminName.split(' ').slice(0,2).map(x=>x[0]).join('')}</div></div></header>{children}</main>{menuOpen&&<button className="scrim" onClick={()=>setMenuOpen(false)} aria-label="Fermer le menu"/>}</div>;
}
