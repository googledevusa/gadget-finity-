import React from 'react';
import { ArrowLeft, ArrowRight, Clock3, Headphones, MapPin, Navigation, Phone } from 'lucide-react';
import './store-locator.css';

const mapSearch = 'https://www.google.com/maps/search/?api=1&query=Gadget+Finity+Bangladesh';

export function StoreSpotlight({ openLocator }) {
  return <section className="store-spotlight" aria-label="Find a Gadget Finity store">
    <img className="store-spotlight-image" src={`${import.meta.env.BASE_URL}assets/gadget-finity-store.jpg`} alt="Gadget Finity storefront" loading="lazy" />
    <div className="store-spotlight-shade" />
    <div className="store-spotlight-copy"><span>COME SAY HELLO</span><h2>Find your<br/><em>Gadget Finity.</em></h2><p>See store and pickup information in one place.</p><button onClick={openLocator}>Explore our locations <ArrowRight size={16}/></button></div>
    <a className="store-hotspot" href="/store-locator" onClick={event=>{event.preventDefault();openLocator();}} aria-label="Open Gadget Finity store locator"><span className="store-hotspot-ripple"/><span className="store-hotspot-ripple store-hotspot-ripple--delay"/><span className="store-hotspot-pin"><MapPin size={25} fill="currentColor"/></span><small>FIND US</small></a>
    <span className="store-spotlight-index">GADGET FINITY · LOCATIONS</span>
  </section>;
}

export default function StoreLocatorPage({ goHome }) {
  return <main className="store-locator-page">
    <section className="locator-hero">
      <img src={`${import.meta.env.BASE_URL}assets/gadget-finity-store.jpg`} alt="Gadget Finity storefront" />
      <div className="locator-hero-overlay" />
      <a className="locator-back" href="/" onClick={event=>{event.preventDefault();goHome();}}><ArrowLeft size={15}/> Back to store</a>
      <div className="locator-hero-title"><span>GADGET FINITY · FIND US</span><h1>Good tech,<br/><em>closer to you.</em></h1><p>Find directions and get in touch before you visit.</p></div>
      <div className="locator-hero-pin"><span className="store-hotspot-ripple"/><span className="store-hotspot-ripple store-hotspot-ripple--delay"/><span className="store-hotspot-pin"><MapPin size={25} fill="currentColor"/></span></div>
    </section>
    <section className="locator-content">
      <div className="locator-intro"><span className="shop-overline">YOUR LOCAL GADGET FINITY</span><h2>Let’s get you <em>there.</em></h2><p>Our store locator helps you find Gadget Finity and plan your visit. For the most accurate current address and pickup availability, contact our team before travelling.</p></div>
      <article className="locator-card"><div className="locator-card-pin"><MapPin size={20}/></div><div className="locator-card-body"><span className="shop-overline">GADGET FINITY · BANGLADESH</span><h3>Visit or arrange a pickup</h3><p>Check the current store location and opening details with our team.</p><div className="locator-card-meta"><span><Clock3 size={15}/> Hours vary — please confirm ahead</span><a href="tel:+8801959130037"><Phone size={15}/> +88019 5913 0037</a></div><div className="locator-card-actions"><a className="shop-primary" href={mapSearch} target="_blank" rel="noreferrer">Open map search <Navigation size={15}/></a><a className="locator-contact" href="https://admin.gadgetfinity.store/contact/" target="_blank" rel="noreferrer"><Headphones size={15}/> Contact the store</a></div></div></article>
      <div className="locator-note"><MapPin size={17}/><span>Store addresses can change. Please confirm the exact location with Gadget Finity before setting out.</span></div>
    </section>
  </main>;
}
