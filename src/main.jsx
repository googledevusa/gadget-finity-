import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ArrowDownRight, ArrowLeft, ArrowRight, ArrowUpRight, BadgeCheck, Check, Facebook, Instagram,
  ChevronDown, ChevronRight, CircleUserRound, Headphones, Heart, Laptop,
  MapPin, Menu, PackageCheck, Search, ShieldCheck, ShoppingBag, ShoppingCart,
  Sparkles, Truck, X,
} from 'lucide-react';
import { categories as categoryList, features } from './data.js';
import { CartDrawer, CartPage, CheckoutPage, OrderSuccess, ProductPage } from './shop-pages.jsx';
import AccountPage from './account-page.jsx';
import StoreLocatorPage, { StoreSpotlight } from './store-locator.jsx';
import { PolicyPage } from './policy-pages.jsx';
import AdminDashboard from './admin-dashboard.jsx';
import defaultStoreConfig from '../storefront-config.json';
import './styles.css';
import './shop-pages.css';
import './shop-catalog.css';
import './product-image-sizing.css';
import './header-shop.css';
import './product-lightbox.css';
import './order-confirmation.css';
import './order-tracker.css';

const FALLBACK_PHOTO = 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=850&q=82';
const money = value => value ? `৳ ${Number(value).toLocaleString('en-BD')}` : '';

function Brand({ footer = false, footerConfig, site = {} }) {
  return <a className={`brand ${footer ? 'brand--footer' : ''} ${site.logoUrl ? 'brand--custom-logo' : ''}`} href="/" aria-label="Gadget Finity home">
    <span className="brand-image"><img src={site.logoUrl || (footer && footerConfig?.logoUrl) || `${import.meta.env.BASE_URL}assets/gadget-finity-logo.png`} alt="" /></span>
    <span className="brand-word">{site.brandFirst||'Gadget'}<span>{site.brandAccent||'Finity'}</span><small>{site.brandTagline||'TECH FOR EVERY DAY'}</small></span>
  </a>;
}

function Header({ cartCount, active, setActive, query, setQuery, onCart, onAccount, onOpenProduct, onStoreLocator, onTrackOrder, onShop, site, navigation }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [searchBusy, setSearchBusy] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [activeSuggestion, setActiveSuggestion] = useState(-1);
  useEffect(() => {
    const term = query.trim();
    setActiveSuggestion(-1);
    if (term.length < 2) { setSuggestions([]); setSearchBusy(false); return; }
    let active = true;
    const timer = setTimeout(async () => {
      setSearchBusy(true);
      try {
        const response = await fetch(`/gf-api/search?q=${encodeURIComponent(term)}`);
        const data = await response.json();
        if (active) setSuggestions(data.products || []);
      } catch { if (active) setSuggestions([]); }
      finally { if (active) setSearchBusy(false); }
    }, 240);
    return () => { active = false; clearTimeout(timer); };
  }, [query]);
  const chooseSuggestion = product => { setQuery(''); setSuggestions([]); setSearchFocused(false); setSearchOpen(false); onOpenProduct(product); };
  const searchKeyDown = event => {
    if (event.key === 'Escape') { setSearchFocused(false); setSearchOpen(false); return; }
    if (event.key === 'ArrowDown') { event.preventDefault(); setActiveSuggestion(index => Math.min(index + 1, suggestions.length - 1)); }
    if (event.key === 'ArrowUp') { event.preventDefault(); setActiveSuggestion(index => Math.max(index - 1, -1)); }
    if (event.key === 'Enter' && activeSuggestion >= 0 && suggestions[activeSuggestion]) { event.preventDefault(); chooseSuggestion(suggestions[activeSuggestion]); }
  };
  const searchResults = (mobile = false) => searchFocused && query.trim().length >= 2 && <div className={`search-results ${mobile ? 'search-results--mobile' : ''}`} role="listbox" aria-label="Product suggestions">
    {searchBusy ? <div className="search-result-message">Searching the store…</div> : suggestions.length ? suggestions.map((product, index) => <button type="button" role="option" aria-selected={activeSuggestion === index} key={product.id} className={`search-result ${activeSuggestion === index ? 'is-active' : ''}`} onMouseDown={event => event.preventDefault()} onClick={() => chooseSuggestion(product)}><img src={product.images?.[0]?.src || FALLBACK_PHOTO} alt=""/><span><b>{product.name}</b><small>{product.categories?.[0]?.name || 'Gadget Finity'}</small></span><strong>{money(product.price) || 'Ask us'}</strong></button>) : <div className="search-result-message">No matching products found.</div>}
  </div>;
  const menus = navigation || defaultStoreConfig.navigation;
  const normalizeLink = url => {
    try {
      const parsed = new URL(url, window.location.origin);
      const internal = parsed.origin === window.location.origin || parsed.hostname === 'gadgetfinity.store';
      return { href: internal ? `${parsed.pathname}${parsed.search}${parsed.hash}` : url, external: !internal && /^https?:$/.test(parsed.protocol) };
    } catch { return { href: url || '#', external: false }; }
  };
  const menuId = label => {
    const normalized = label.toLowerCase();
    return /home/.test(normalized) ? 'home' : /categor/.test(normalized) ? 'categories' : /deal|offer/.test(normalized) ? 'deals' : /story|about/.test(normalized) ? 'story' : /shop|product/.test(normalized) ? 'shop' : normalized.replace(/[^a-z0-9]+/g, '-');
  };
  const primaryItems = (menus.primary || []).map(item => ({ ...item, ...normalizeLink(item.url), id: menuId(item.label) }));
  const renderAnnouncementLinks = (items, className, label) => <nav className={`announcement-side ${className}`} aria-label={label}>{items.map((item,index) => {
    const link = normalizeLink(item.url);
    const isLocator = link.href.replace(/\/$/,'') === '/store-locator';
    const isTrackOrder=/track\s*order/i.test(item.label);
    return <a key={`${item.label}-${index}`} href={isTrackOrder?'#track-order':link.href} target={!isTrackOrder&&link.external ? '_blank' : undefined} rel={!isTrackOrder&&link.external ? 'noreferrer' : undefined} onClick={isTrackOrder?event=>{event.preventDefault();onTrackOrder();}:isLocator ? event=>{event.preventDefault();onStoreLocator();} : undefined}>{item.label}</a>;
  })}</nav>;
  return <>
    <div className="announcement" aria-label="Gadget Finity links and announcements">
      {renderAnnouncementLinks(menus.announcementLeft || [], 'announcement-left', 'Company links')}
      <div className="announcement-marquee" aria-label="Good tech. Good days. Free delivery on orders over ৳ 5,000"><div className="announcement-track"><div className="announcement-copy"><span>Good tech. Good days.</span><span className="announce-dot" /> Free delivery on orders over ৳ 5,000 <a href="#shop">Find your next favourite <ArrowUpRight size={12} /></a><span className="announcement-separator">✳</span></div><div className="announcement-copy" aria-hidden="true"><span>Good tech. Good days.</span><span className="announce-dot" /> Free delivery on orders over ৳ 5,000 <a href="#shop" tabIndex={-1}>Find your next favourite <ArrowUpRight size={12} /></a><span className="announcement-separator">✳</span></div></div></div>
      {renderAnnouncementLinks(menus.announcementRight || [], 'announcement-right', 'Order and phone links')}
    </div>
    <header className="header" id="home">
      <div className="header-main wrap">
        <button className="icon-button mobile-menu" aria-label="Open menu" onClick={() => setMenuOpen(!menuOpen)}><Menu size={22} /></button>
        <Brand site={site}/>
        <div className="search-wrap"><label className="searchbox"><Search size={17} /><input value={query} onFocus={() => setSearchFocused(true)} onBlur={() => setTimeout(() => setSearchFocused(false), 140)} onKeyDown={searchKeyDown} onChange={e => setQuery(e.target.value)} placeholder="What are you looking for?" aria-autocomplete="list" aria-expanded={searchFocused && suggestions.length > 0}/><kbd>⌘ K</kbd><button type="button" aria-label="Search" onClick={() => { if (suggestions[0]) chooseSuggestion(suggestions[0]); else setSearchFocused(true); }}><ArrowRight size={16}/></button></label>{searchResults()}</div>
        <div className="header-actions">
          <button className="icon-button search-toggle" aria-label="Open search" onClick={() => setSearchOpen(!searchOpen)}><Search size={21} /></button>
          <button className="header-shop-button" onClick={onShop}><ArrowUpRight size={15}/><span>Shop all</span></button>
          <button className="icon-button wishlist" aria-label="Wishlist"><Heart size={20} /></button>
          <button className="icon-button account" aria-label="My account" onClick={onAccount}><CircleUserRound size={20} /></button>
          <button className="cart-button" onClick={onCart}><ShoppingBag size={19}/><span>Bag</span><b>{cartCount}</b></button>
        </div>
      </div>
      {searchOpen && <div className="mobile-search-wrap wrap"><div className="mobile-search"><Search size={18}/><input autoFocus value={query} onFocus={() => setSearchFocused(true)} onBlur={() => setTimeout(() => setSearchFocused(false), 140)} onKeyDown={searchKeyDown} onChange={e => setQuery(e.target.value)} placeholder="Search gadgets, brands, and more"/><button onClick={() => {setSearchOpen(false);setSearchFocused(false);}} aria-label="Close search"><X size={18}/></button></div>{searchResults(true)}</div>}
      <nav className={`nav wrap ${menuOpen ? 'nav--open' : ''}`}>
        {primaryItems.map((item,index) => <a key={`${item.id}-${index}`} className={active === item.id ? 'active' : ''} href={item.id==='shop'?'/shop':item.href} target={item.external ? '_blank' : undefined} rel={item.external ? 'noreferrer' : undefined} onClick={event => {if(item.id==='shop'){event.preventDefault();onShop();}else if (!item.external) setActive(item.id);setMenuOpen(false);}}>{item.label}{item.id === 'categories' && <ChevronDown size={12}/>}</a>)}
        <span className="nav-spacer"/><span className="nav-note"><span/> Curated for your kind of day</span>
      </nav>
    </header>
  </>;
}

function Hero({ config }) {
  const [slide, setSlide] = useState(0);
  const slides = config?.slides?.length ? config.slides : defaultStoreConfig.hero.slides;
  const current = slides[slide % slides.length];
  useEffect(()=>{setSlide(index=>index%slides.length);},[slides.length]);
  useEffect(()=>{if(slides.length<2)return;const timer=setInterval(()=>setSlide(index=>(index+1)%slides.length),Math.max(3,Number(config.intervalSeconds)||7)*1000);return()=>clearInterval(timer);},[slides.length,config.intervalSeconds]);
  const change = step => setSlide(index => (index + step + slides.length) % slides.length);
  const heroStyle={'--hero-title-size':`${config.titleSize||82}px`,'--hero-title-color':config.titleColor||'#fff','--hero-accent-color':config.accentColor||'#ffa06b','--hero-copy-color':config.copyColor||'#d2cec9'};
  return <section className={`hero hero--${current.tone} hero--animation-${config.animation||'fade'}`} style={heroStyle}>
    <div className="hero-image" style={{ '--hero-photo': `url('${current.image}')` }} />
    {current.video && <video className="hero-video" autoPlay muted loop playsInline preload="metadata" poster={current.image} aria-label="Featured Gadget Finity product video"><source src={current.video} type={/\.webm(?:$|\?)/i.test(current.video)?'video/webm':'video/mp4'} /></video>}
    <div className="hero-wash" />
    <div className="hero-content">
      <span className="eyebrow"><i/> {current.eyebrow}</span>
      <div className="hero-content-animated" key={`${slide}-${config.animation}`}><h1>{current.title}<br/><em>{current.accent}</em></h1>
      <p>{current.text}</p>
      <a className="button button--light" href="#shop">{current.cta}<span><ArrowUpRight size={17}/></span></a>
      <span className="hero-tag"><Sparkles size={13}/>{current.tag}</span>
      </div>
    </div>
    <div className="hero-bottom"><span>{String(slide+1).padStart(2,'0')} <i/> {String(slides.length).padStart(2,'0')}</span><div className="hero-dots">{slides.map((s, i) => <button aria-label={`Go to slide ${i + 1}`} key={`${s.eyebrow}-${i}`} className={slide === i ? 'selected' : ''} onClick={() => setSlide(i)} />)}</div><div className="hero-arrows"><button onClick={() => change(-1)} aria-label="Previous slide"><ArrowLeft size={17}/></button><button onClick={() => change(1)} aria-label="Next slide"><ArrowRight size={17}/></button></div></div>
    <div className="hero-index">GF — 0{slide + 1}</div>
  </section>;
}

function ServiceStrip() {
  const items = [[PackageCheck,'Carefully picked','For quality that lasts'],[Truck,'Delivery that delivers','Across Bangladesh'],[ShieldCheck,'The genuine deal','Always authentic'],[Headphones,'A helping hand','Anytime you need']];
  return <section className="service-strip">{items.map(([Icon,title,text]) => <div className="service-item" key={title}><span className="service-icon"><Icon size={19}/></span><span><b>{title}</b><small>{text}</small></span></div>)}</section>;
}

function SectionHeading({ eyebrow, title, accent, note, link, onLink }) {
  return <div className="section-heading"><div><span className="section-kicker">{eyebrow}</span><h2>{title} <em>{accent}</em></h2>{note && <p>{note}</p>}</div>{link && <a className="text-link" href={onLink?'#categories':'#shop'} onClick={onLink?event=>{event.preventDefault();onLink();}:undefined}>{link}<ArrowUpRight size={15}/></a>}</div>;
}

const categoryLabel = category => String(category?.name || '').replace(/&amp;/g, '&');
const productsInCategory = (products, category) => products.filter(product => product.categories?.some(item => Number(item.id) === Number(category.id)));
const categoryPhoto = (category, products) => category.image?.src || productsInCategory(products, category).find(product => product.images?.[0]?.src)?.images?.[0]?.src || FALLBACK_PHOTO;

function Categories({ categories, products, onSelectCategory, onAllCategories }) {
  const ranked = categoryList.map(local => categories.find(category => categoryLabel(category).toLowerCase() === local.label.toLowerCase())).filter(Boolean);
  const usefulCategories = categories.filter(category => !['uncategorized','shop','products'].includes(category.slug));
  const featured = [...new Map([...ranked, ...usefulCategories.filter(category => !ranked.some(item => item.id === category.id)).sort((a,b)=>(b.count||0)-(a.count||0))].map(category => [category.id, category])).values()].filter(category => category.slug !== 'uncategorized').slice(0, 8);
  return <section className="categories section-pad" id="categories">
    <SectionHeading eyebrow="A GOOD PLACE TO START" title="Find your" accent="thing." note="A few of our favourite corners of the store." link="All categories" onLink={onAllCategories}/>
    <div className="category-grid">{featured.map((category, i) => <button onClick={() => onSelectCategory(category)} className="category-card" key={category.id}><span className="category-art"><img src={categoryPhoto(category, products)} alt="" loading="lazy"/><i>{String(i + 1).padStart(2,'0')}</i></span><span className="category-caption"><b>{categoryLabel(category)}</b><ArrowUpRight size={15}/></span></button>)}</div>
  </section>;
}

function ProductCard({ product, index, addToCart, onOpen }) {
  const price = money(product.price);
  const regular = money(product.regular_price);
  const discount = price && regular && Number(product.regular_price) > Number(product.price) ? Math.round((1 - Number(product.price) / Number(product.regular_price)) * 100) : null;
  const image = product.images?.[0]?.src || FALLBACK_PHOTO;
  return <article className="product-card" style={{'--delay':`${(index % 5) * 45}ms`}}>
    <div className="product-art" onClick={() => onOpen(product)} role="button" tabIndex="0" onKeyDown={e => e.key === 'Enter' && onOpen(product)}>
      <span className="product-label">{product.on_sale ? 'A little less' : index % 3 === 0 ? 'Picked for you' : 'Good choice'}</span>
      <button className="product-heart" aria-label="Add to wishlist" onClick={e => e.stopPropagation()}><Heart size={16}/></button>
      <img src={image} alt={product.images?.[0]?.alt || product.name} loading="lazy" onError={e => {e.currentTarget.src = FALLBACK_PHOTO;}}/>
      <button className="quick-add" aria-label={`Add ${product.name} to bag`} onClick={e => {e.stopPropagation(); addToCart(product);}}><ShoppingBag size={16}/><span>Add to bag</span></button>
    </div>
    <div className="product-info"><div className="product-category">{product.categories?.length ? product.categories[0].name : 'Everyday tech'}</div><button className="product-name" onClick={() => onOpen(product)}>{product.name}</button>
      <div className="product-price">{price ? <><strong>{price}</strong>{regular && regular !== price && <del>{regular}</del>}</> : <strong className="price-pending">Price on request</strong>}{discount && <span className="discount-badge">-{discount}%</span>}</div>
      <button className="mobile-add" onClick={() => addToCart(product)}><ShoppingBag size={15}/> Add to bag</button>
    </div>
  </article>;
}

function sortSectionProducts(products, sort) {
  const ordered=[...products];
  if(sort==='newest')ordered.sort((a,b)=>new Date(b.date_created||0)-new Date(a.date_created||0));
  if(sort==='price_asc')ordered.sort((a,b)=>(Number(a.price)||0)-(Number(b.price)||0));
  if(sort==='price_desc')ordered.sort((a,b)=>(Number(b.price)||0)-(Number(a.price)||0));
  if(sort==='name_asc')ordered.sort((a,b)=>(a.name||'').localeCompare(b.name||''));
  if(sort==='menu_order')ordered.sort((a,b)=>(Number(a.menu_order)||0)-(Number(b.menu_order)||0));
  return ordered;
}

function ProductRail({ section, sectionIndex, products, addToCart, onOpen, onViewAll, emptyMessage }) {
  const { id, title, accent, eyebrow, note, layout='rail', bannerImage, bannerTitle, bannerHeadline, bannerButtonText, bannerButtonUrl } = section;
  const hasBanner = Boolean(bannerImage || bannerTitle || bannerHeadline || (bannerButtonText && bannerButtonUrl));
  const railId = `rail-${String(id||title).replace(/\W/g, '').toLowerCase()}`;
  const scroll = direction => document.getElementById(railId)?.scrollBy({left: direction * 320, behavior:'smooth'});
  return <section className={`product-section product-section--${layout}`} id={sectionIndex===0?'shop':undefined}>
    <div className="rail-heading"><SectionHeading eyebrow={eyebrow} title={title} accent={accent} note={note} link="See everything" onLink={onViewAll}/><div className="rail-controls">{layout==='rail'&&<><button onClick={() => scroll(-1)} aria-label="Scroll left"><ArrowLeft size={17}/></button><button onClick={() => scroll(1)} aria-label="Scroll right"><ArrowRight size={17}/></button></>}</div></div>
    {products.length ? <div className={layout==='grid'?'product-section-grid':'product-rail'} id={railId}>{products.map((p,i) => <ProductCard key={p.id} product={p} index={i} addToCart={addToCart} onOpen={onOpen}/>)}</div> : <div className="empty-state"><span>✳</span><b>{emptyMessage || 'Good things are on their way.'}</b><small>Give us a little moment, or try another category.</small></div>}
    {hasBanner&&<aside className={`section-banner${bannerImage?' section-banner--image':''}`} style={bannerImage?{'--section-banner-image':`url("${bannerImage}")`}:undefined}><div className="section-banner-copy">{bannerTitle&&<span>{bannerTitle}</span>}{bannerHeadline&&<h3>{bannerHeadline}</h3>}{bannerButtonText&&bannerButtonUrl&&<a href={bannerButtonUrl}>{bannerButtonText}<ArrowUpRight size={16}/></a>}</div></aside>}
  </section>;
}

function CatalogLoadError({ onRetry }) {
  return <div className="catalog-load-error" role="status"><span>We couldn’t load the live product catalog.</span><button onClick={onRetry}>Try again</button></div>;
}

function AllCategoriesPage({ categories, products, openCategory, goHome, loading }) {
  const all = [...categories].filter(category => category.slug !== 'uncategorized').sort((a,b)=>categoryLabel(a).localeCompare(categoryLabel(b)));
  return <main className="shop-page all-categories-page"><div className="shop-breadcrumb"><button onClick={goHome}>Home</button><ChevronRight size={13}/><span>All categories</span></div><div className="shop-page-heading"><span className="shop-overline">BROWSE THE WOOCommerce CATALOG</span><h1>Find your <em>category.</em></h1><p>Explore categories straight from the Gadget Finity product catalog.</p></div>{loading?<div className="empty-state">Loading WooCommerce categories…</div>:all.length?<div className="all-category-grid">{all.map((category,index)=><button className="all-category-card" key={category.id} onClick={()=>openCategory(category)}><span className="all-category-image"><img src={categoryPhoto(category,products)} alt="" loading="lazy"/><i>{String(index+1).padStart(2,'0')}</i></span><span className="all-category-info"><b>{categoryLabel(category)}</b><small>{productsInCategory(products,category).length} {productsInCategory(products,category).length===1?'product':'products'}</small><ArrowUpRight size={16}/></span></button>)}</div>:<div className="empty-state">No categories are available right now.</div>}</main>;
}

function CategoryPage({ category, categories, products, addToCart, openProduct, openCategory, goAllCategories, goHome, loading }) {
  if (!category) return loading ? <main className="shop-page category-page"><div className="empty-state">Loading category from WooCommerce…</div></main> : <AllCategoriesPage categories={categories} products={products} openCategory={openCategory} goHome={goHome} loading={loading}/>;
  const matches = category ? productsInCategory(products,category) : [];
  return <main className="shop-page category-page"><div className="shop-breadcrumb"><button onClick={goHome}>Home</button><ChevronRight size={13}/><button onClick={goAllCategories}>All categories</button><ChevronRight size={13}/><span>{category?categoryLabel(category):'Loading category'}</span></div>{category&&<><div className="category-page-hero"><img src={categoryPhoto(category,products)} alt=""/><div><span className="shop-overline">WOOCommerce CATEGORY</span><h1>{categoryLabel(category)} <em>for you.</em></h1><p>{matches.length} {matches.length===1?'product':'products'} in this category</p></div></div><div className="category-page-toolbar"><div><span className="shop-overline">SHOP BY CATEGORY</span><h2>{categoryLabel(category)} products</h2></div><button className="shop-secondary" onClick={goAllCategories}>Browse all categories <ArrowRight size={15}/></button></div>{loading&&!products.length?<div className="empty-state">Loading WooCommerce products…</div>:matches.length?<div className="category-product-grid">{matches.map((product,index)=><ProductCard key={product.id} product={product} index={index} addToCart={addToCart} onOpen={openProduct}/>)}</div>:loading?<div className="empty-state">Refreshing WooCommerce products…</div>:<div className="empty-state"><span>✳</span><b>No products in this category yet.</b><small>Browse another WooCommerce category to find your next favourite.</small><button className="shop-primary" onClick={goAllCategories}>See all categories <ArrowRight size={15}/></button></div>}</>}</main>;
}

function ShopPage({ products, categories, addToCart, openProduct, goHome, loading }) {
  const [categoryIds,setCategoryIds]=useState([]);
  const [query,setQuery]=useState('');
  const [minPrice,setMinPrice]=useState('');
  const [maxPrice,setMaxPrice]=useState('');
  const [inStockOnly,setInStockOnly]=useState(false);
  const [sort,setSort]=useState('featured');
  const toggleCategory=id=>setCategoryIds(current=>current.includes(String(id))?current.filter(value=>value!==String(id)):[...current,String(id)]);
  const clearFilters=()=>{setCategoryIds([]);setQuery('');setMinPrice('');setMaxPrice('');setInStockOnly(false);setSort('featured');};
  const matches=products.filter(product=>{
    const price=Number(product.price)||0;
    return (!query||`${product.name||''} ${product.sku||''}`.toLowerCase().includes(query.toLowerCase()))
      && (!categoryIds.length||product.categories?.some(category=>categoryIds.includes(String(category.id))))
      && (!minPrice||price>=Number(minPrice))&&(!maxPrice||price<=Number(maxPrice))
      && (!inStockOnly||product.stock_status==='instock');
  });
  if(sort==='newest')matches.sort((a,b)=>new Date(b.date_created||0)-new Date(a.date_created||0));
  if(sort==='price-low')matches.sort((a,b)=>(Number(a.price)||0)-(Number(b.price)||0));
  if(sort==='price-high')matches.sort((a,b)=>(Number(b.price)||0)-(Number(a.price)||0));
  if(sort==='name')matches.sort((a,b)=>(a.name||'').localeCompare(b.name||''));
  const sortedCategories=[...categories].filter(category=>category.slug!=='uncategorized').sort((a,b)=>categoryLabel(a).localeCompare(categoryLabel(b)));
  return <main className="shop-page shop-all-page"><div className="shop-breadcrumb"><button onClick={goHome}>Home</button><ChevronRight size={13}/><span>Shop all</span></div><div className="shop-page-heading"><span className="shop-overline">THE FULL GADGET FINITY COLLECTION</span><h1>Shop all <em>the good stuff.</em></h1><p>Explore every product in our WooCommerce catalog and find your next favourite.</p></div><div className="shop-all-layout"><aside className="shop-filter-panel"><div className="shop-filter-heading"><div><span className="shop-overline">NARROW IT DOWN</span><h2>Filters</h2></div><button type="button" onClick={clearFilters}>Clear all</button></div><label className="shop-filter-search"><span>Search products</span><div><Search size={15}/><input value={query} onChange={event=>setQuery(event.target.value)} placeholder="Name or product code"/></div></label><details className="shop-filter-group shop-category-dropdown"><summary><span>Categories</span><small>{categoryIds.length?categoryIds.length+" selected":sortedCategories.length+" categories"}</small><ChevronDown size={14}/></summary><div className="shop-category-options">{sortedCategories.map(category=><label className="shop-filter-check" key={category.id}><input type="checkbox" checked={categoryIds.includes(String(category.id))} onChange={()=>toggleCategory(category.id)}/><span>{categoryLabel(category)}</span><small>{category.count||0}</small></label>)}</div></details><fieldset className="shop-filter-group"><legend>Price range (৳)</legend><div className="shop-price-fields"><input type="number" min="0" value={minPrice} onChange={event=>setMinPrice(event.target.value)} placeholder="Min" aria-label="Minimum price"/><span>to</span><input type="number" min="0" value={maxPrice} onChange={event=>setMaxPrice(event.target.value)} placeholder="Max" aria-label="Maximum price"/></div></fieldset><label className="shop-filter-stock"><input type="checkbox" checked={inStockOnly} onChange={event=>setInStockOnly(event.target.checked)}/> In stock only</label></aside><section className="shop-all-results"><div className="shop-all-toolbar"><p>{loading&&products.length===0?'Loading products…':`${matches.length} ${matches.length===1?'product':'products'}`}</p><label>Sort by<select value={sort} onChange={event=>setSort(event.target.value)}><option value="featured">Featured</option><option value="newest">Newest</option><option value="price-low">Price: low to high</option><option value="price-high">Price: high to low</option><option value="name">Name: A to Z</option></select></label></div>{loading&&!products.length?<div className="empty-state">Loading the full WooCommerce catalog…</div>:matches.length?<div className="shop-all-product-grid">{matches.map((product,index)=><ProductCard key={product.id} product={product} index={index} addToCart={addToCart} onOpen={openProduct}/>)}</div>:loading?<div className="empty-state">Refreshing WooCommerce products…</div>:<div className="empty-state"><span>✳</span><b>No products match these filters.</b><small>Try adjusting your search or clear the filters to see the full catalog.</small><button className="shop-primary" onClick={clearFilters}>Clear filters</button></div>}</section></div></main>;
}

function OfferBanner({ onShop }) {
  return <section className="offer-banner" id="deals"><div className="offer-orb"/><div className="offer-content"><span className="eyebrow"><i/> THE LITTLE THINGS ADD UP</span><h2>A good find.<br/><em>An even better price.</em></h2><p>Find the good deals tucked into every corner of the store.</p><button className="button button--dark" onClick={onShop}>Find a good deal <ArrowUpRight size={16}/></button></div><div className="offer-side"><span>GF / DEALS</span><div className="offer-stamp"><b>GOOD<br/>FIND!</b><small>HAPPY SHOPPING</small></div></div><span className="offer-coords">23°48' N / 90°24' E</span></section>;
}

function StoryAndFeatures() {
  return <>
    <section className="story section-pad" id="story"><div className="story-label"><span className="tiny-spark">✳</span><span>HELLO, WE'RE GADGET FINITY</span><span className="story-rule"/></div><div className="story-copy"><span className="section-kicker">A LITTLE ABOUT US</span><h2>Good tech should make<br/>life feel <em>a little easier.</em></h2><p>We started Gadget Finity with a simple idea: finding the right tech should feel just as good as using it. So we brought together the everyday essentials, clever upgrades, and little things worth getting excited about—all in one happy place.</p><a className="text-link" href="#footer">Get to know us <ArrowUpRight size={15}/></a></div><div className="story-number">01 <span>—</span> ABOUT</div></section>
    <section className="feature-band">{features.map((f,i) => <div className="feature-card" key={f.title}><span className="feature-no">0{i+1} / 03</span><span className="feature-icon">{f.icon}</span><h3>{f.title}</h3><p>{f.text}</p><ArrowDownRight className="feature-arrow" size={18}/></div>)}</section>
  </>;
}

function Footer({ config }) {
  const footer=config?.footer||defaultStoreConfig.footer;
  const style={'--footer-background':footer.backgroundColor,'--footer-text-color':footer.textColor,'--footer-custom-size':`${footer.fontSize||10}px`};
  return <footer className="footer" id="footer" style={style}><div className="footer-top"><div className="footer-brand-col"><Brand footer footerConfig={footer} site={config.site}/><p>{footer.description}</p><div className="socials"><a href="https://web.facebook.com/gadgetfinity.store" target="_blank" rel="noreferrer" aria-label="Gadget Finity on Facebook"><Facebook size={15}/></a><a href="https://www.instagram.com/gadgetfinity.store" target="_blank" rel="noreferrer" aria-label="Gadget Finity on Instagram"><Instagram size={15}/></a></div></div>{footer.columns.map((column,columnIndex)=><div className="footer-col" key={`${column.title}-${columnIndex}`}><span>{column.title}</span>{column.items.map((item,itemIndex)=><a href={item.url} key={`${item.label}-${itemIndex}`}>{item.label}</a>)}</div>)}<div className="newsletter"><span>THE GOOD STUFF, OCCASIONALLY</span><h3>A happy little note<br/>from us to you.</h3><form onSubmit={e=>{e.preventDefault();e.currentTarget.reset();}}><input placeholder="Your email address" type="email" required/><button aria-label="Subscribe"><ArrowRight size={17}/></button></form><small>No noise. Just lovely finds and the occasional good deal.</small></div></div><div className="footer-bottom"><span>{footer.copyright}</span><span><a href="/page/privacy-policy">Privacy</a> <i/> <a href="/page/delivery-terms-and-conditions">Delivery Terms</a></span><a className="back-top" href="#home">Back to the top ↑</a></div></footer>;
}

function WhatsAppFloat() {
  return <a className="whatsapp-float" href="https://wa.me/8801959130037?text=Hi%20Gadget%20Finity%2C%20I%20need%20help." target="_blank" rel="noreferrer" aria-label="Chat with Gadget Finity on WhatsApp">
    <svg viewBox="0 0 32 32" aria-hidden="true" focusable="false"><path fill="currentColor" d="M16.04 3.2A12.72 12.72 0 0 0 5.1 22.42L3.3 28.8l6.54-1.72a12.8 12.8 0 0 0 6.18 1.58h.01A12.73 12.73 0 0 0 16.04 3.2Zm-.01 23.3h-.01a10.6 10.6 0 0 1-5.4-1.48l-.39-.23-3.88 1.02 1.04-3.78-.26-.4a10.58 10.58 0 1 1 8.9 4.87Zm5.81-7.93c-.32-.16-1.89-.93-2.18-1.04-.29-.1-.5-.16-.71.16-.21.32-.82 1.04-1 1.25-.19.21-.37.24-.69.08-.32-.16-1.35-.5-2.57-1.59-.95-.85-1.59-1.9-1.77-2.22-.18-.32-.02-.49.14-.65.14-.14.32-.37.48-.55.16-.18.21-.32.32-.53.1-.21.05-.4-.03-.56-.08-.16-.71-1.72-.98-2.35-.26-.61-.52-.53-.71-.54h-.61c-.21 0-.55.08-.84.4-.29.32-1.1 1.08-1.1 2.64s1.13 3.07 1.29 3.28c.16.21 2.22 3.39 5.37 4.76.75.32 1.33.52 1.79.66.75.24 1.43.2 1.97.12.6-.09 1.89-.77 2.16-1.51.26-.74.26-1.38.18-1.51-.08-.14-.29-.22-.61-.38Z"/></svg>
  </a>;
}

function OrderTrackerDialog({close}) {
  const [orderId,setOrderId]=useState('');
  const [phone,setPhone]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [result,setResult]=useState(null);
  useEffect(()=>{const onKeyDown=event=>event.key==='Escape'&&close();window.addEventListener('keydown',onKeyDown);return()=>window.removeEventListener('keydown',onKeyDown);},[close]);
  const search=async event=>{event.preventDefault();setBusy(true);setError('');setResult(null);try{const response=await fetch('/gf-api/order-tracking',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({order_id:orderId,phone})});const data=await response.json();if(!response.ok)throw new Error(data.error||'We could not find that order.');setResult(data);}catch(reason){setError(reason.message||'Order tracking is temporarily unavailable.');}finally{setBusy(false);}};
  const status=String(result?.status||'').replace(/-/g,' ');
  const address=result?.shipping?.address_1||result?.billing?.address_1;
  const city=result?.shipping?.city||result?.billing?.city;
  return <div className="order-tracker-backdrop" onMouseDown={event=>event.target===event.currentTarget&&close()}><section className="order-tracker-dialog" role="dialog" aria-modal="true" aria-labelledby="order-tracker-title"><button className="order-tracker-close" onClick={close} aria-label="Close order tracker"><X size={19}/></button><span className="shop-overline">GADGET FINITY ORDER HELP</span><h2 id="order-tracker-title">Track your order</h2><p>Enter the order ID and the phone number used at checkout.</p><form onSubmit={search}><label>Order ID<input required value={orderId} onChange={event=>setOrderId(event.target.value)} placeholder="For example, 349" autoComplete="off"/></label><label>Phone number<input required type="tel" inputMode="tel" value={phone} onChange={event=>setPhone(event.target.value)} placeholder="01XXXXXXXXX" autoComplete="tel"/></label><button className="shop-primary" disabled={busy}>{busy?'Searching…':'Search order'} <Search size={16}/></button></form>{error&&<div className="order-tracker-error" role="alert">{error}</div>}{result&&<div className="order-tracker-result"><div className="order-tracker-result-heading"><div><span className="shop-overline">ORDER #{result.number}</span><h3>{status}</h3></div><span className="order-status-pill">{status}</span></div>{result.date_created&&<small className="order-tracker-date">Placed {new Date(result.date_created).toLocaleDateString()}</small>}<div className="order-tracker-items">{result.line_items.map((item,index)=><div className="order-tracker-item" key={`${item.name}-${index}`}>{item.image?<img src={item.image} alt=""/>:<span className="order-tracker-item-placeholder"><ShoppingBag size={17}/></span>}<span><b>{item.name}</b><small>Quantity: {item.quantity}</small></span><strong>{taka(item.total)}</strong></div>)}</div><div className="order-tracker-facts"><span><b>Delivery to</b>{[address,city,result?.shipping?.postcode||result?.billing?.postcode].filter(Boolean).join(', ')||'Address not available'}</span><span><b>Payment</b>{result.payment_method_title||'Payment details unavailable'}</span><span><b>Order total</b>{result.total?taka(result.total):'Price on request'}</span></div></div>}</section></div>;
}

function MobileNav({ active, setActive, cartCount, onAccount, onShop }) {
  const tabs = [[Laptop,'Home','home'],[Menu,'Shop','shop'],[Sparkles,'Deals','deals'],[CircleUserRound,'Account','account']];
  return <nav className="mobile-nav">{tabs.map(([Icon,label,id]) => <a href={id === 'account' ? '/account' : id==='shop'?'/shop':`#${id}`} onClick={e=>{setActive(id);if(id==='account'){e.preventDefault();onAccount();}if(id==='shop'){e.preventDefault();onShop();}}} className={active === id ? 'active' : ''} key={id}><span className="mobile-tab-icon"><Icon size={20}/>{id === 'shop' && cartCount > 0 && <b>{cartCount}</b>}</span><small>{label}</small></a>)}</nav>;
}

function ProductModal({ product, close, addToCart }) {
  if (!product) return null;
  const img = product.images?.[0]?.src || FALLBACK_PHOTO;
  return <div className="modal-backdrop" onMouseDown={e => e.target === e.currentTarget && close()}><div className="product-modal"><button className="modal-close" onClick={close} aria-label="Close"><X size={20}/></button><div className="modal-img"><img src={img} alt="" onError={e=>e.currentTarget.src=FALLBACK_PHOTO}/></div><div className="modal-details"><span className="section-kicker">{product.categories?.[0]?.name || 'A GADGET FINITY FIND'}</span><h2>{product.name}</h2><p>{product.short_description?.replace(/<[^>]*>/g,'') || 'A thoughtful little upgrade for your everyday. Reach out to us to check availability and current pricing.'}</p><strong>{money(product.price) || 'Price on request'}</strong><button className="button button--dark" onClick={() => {addToCart(product);close();}}><ShoppingBag size={17}/> Add to bag</button><a className="modal-permalink" href={product.permalink} target="_blank" rel="noreferrer">Product details at the store <ArrowUpRight size={14}/></a></div></div></div>;
}

function App() {
  const [catalog, setCatalog] = useState(()=>{try{const saved=JSON.parse(localStorage.getItem('gf-catalog-cache')||'null');return saved&&Array.isArray(saved.products)?saved:{products:[],categories:[]};}catch{return {products:[],categories:[]};}});
  const [catalogError,setCatalogError]=useState(false);
  const [storeConfig,setStoreConfig] = useState(defaultStoreConfig);
  const [loading, setLoading] = useState(()=>{try{return !JSON.parse(localStorage.getItem('gf-catalog-cache')||'null')?.products?.length;}catch{return true;}});
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState('All');
  const [active, setActive] = useState('home');
  const [cart, setCart] = useState(()=>{try{return JSON.parse(localStorage.getItem('gf-cart')||'[]')}catch{return []}});
  const pathPage=()=>window.location.pathname==='/admin'?'admin':window.location.pathname.startsWith('/product/')?'product':window.location.pathname.startsWith('/category/')?'category':window.location.pathname==='/categories'?'categories':window.location.pathname==='/shop'?'shop':window.location.pathname.startsWith('/page/')?'policy':window.location.pathname==='/store-locator'?'store-locator':window.location.pathname==='/cart'?'cart':window.location.pathname==='/checkout'?'checkout':window.location.pathname==='/order-complete'?'success':window.location.pathname==='/account'?'account':'home';
  const [page, setPage] = useState(pathPage);
  const [categorySlug, setCategorySlug] = useState(()=>decodeURIComponent(window.location.pathname.split('/').filter(Boolean).at(-1)||''));
  const [policySlug, setPolicySlug] = useState(()=>decodeURIComponent(window.location.pathname.split('/').filter(Boolean).at(-1)||''));
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [order, setOrder] = useState(()=>{try{return JSON.parse(sessionStorage.getItem('gf-last-order')||'null');}catch{return null;}});
  const [user, setUser] = useState(null);
  const [modal, setModal] = useState(null);
  const [orderTrackerOpen,setOrderTrackerOpen]=useState(false);
  const [toast, setToast] = useState('');
  const refreshCatalog=async()=>{try{const response=await fetch('/gf-api/products');if(!response.ok)throw new Error(`HTTP ${response.status}`);const data=await response.json();if(!Array.isArray(data.products)||!Array.isArray(data.categories))throw new Error('Invalid catalog response');setCatalog(data);localStorage.setItem('gf-catalog-cache',JSON.stringify(data));setCatalogError(false);if(window.location.pathname.startsWith('/product/')){const slug=decodeURIComponent(window.location.pathname.split('/').filter(Boolean).at(-1));setSelectedProduct(data.products.find(p=>p.slug===slug||String(p.id)===slug)||null);}}catch{setCatalogError(true);}finally{setLoading(false);}};
  useEffect(() => {
    refreshCatalog();
    const onFocus=()=>refreshCatalog();
    window.addEventListener('focus',onFocus);
    return()=>window.removeEventListener('focus',onFocus);
  }, []);
  useEffect(() => {
    let active=true;
    const applyConfig=config=>{if(active&&config)setStoreConfig({...defaultStoreConfig,...config,site:{...defaultStoreConfig.site,...(config.site||{})},navigation:{...defaultStoreConfig.navigation,...(config.navigation||{})}});};
    const refreshConfig=()=>fetch('/gf-api/store-config',{cache:'no-store'}).then(response=>response.ok?response.json():null).then(applyConfig).catch(()=>{});
    const applySavedConfig=event=>applyConfig(event.detail);
    refreshConfig();
    window.addEventListener('focus',refreshConfig);
    window.addEventListener('gf-store-config-updated',applySavedConfig);
    return()=>{active=false;window.removeEventListener('focus',refreshConfig);window.removeEventListener('gf-store-config-updated',applySavedConfig);};
  }, []);
  useEffect(() => {
    const site=storeConfig.site||{};
    document.title=site.title||'Gadget Finity — Tech for every day';
    const setMeta=(selector,_attribute,value)=>{let tag=document.head.querySelector(selector);if(!tag){tag=document.createElement('meta');const key=selector.match(/(?:name|property)="([^"]+)/)?.[1];tag.setAttribute(selector.includes('[property=')?'property':'name',key||'');document.head.appendChild(tag);}if(value)tag.setAttribute('content',value);};
    setMeta('meta[name="description"]','name',site.metaDescription||site.description||'');
    setMeta('meta[name="keywords"]','name',site.metaKeywords||'');
    setMeta('meta[property="og:title"]','property',site.metaTitle||site.title||'');
    setMeta('meta[property="og:description"]','property',site.metaDescription||site.description||'');
    let icon=document.head.querySelector('link[rel="icon"]');if(!icon){icon=document.createElement('link');icon.rel='icon';document.head.appendChild(icon);}icon.href=site.faviconUrl||site.logoUrl||`${import.meta.env.BASE_URL}assets/gadget-finity-logo.png`;
  },[storeConfig.site]);
  useEffect(()=>{fetch('/gf-api/account/me',{credentials:'same-origin'}).then(r=>r.ok?r.json():null).then(data=>{if(data?.customer)setUser(data.customer)}).catch(()=>{});},[]);
  useEffect(() => { localStorage.setItem('gf-cart',JSON.stringify(cart)); },[cart]);
  useEffect(() => { const open=e=>openProduct(e.detail); window.addEventListener('gf-open-product',open); return ()=>window.removeEventListener('gf-open-product',open); },[]);
  useEffect(() => { const pop=()=>{const next=pathPage();setPage(next);if(next==='product'){const slug=decodeURIComponent(window.location.pathname.split('/').filter(Boolean).at(-1));setSelectedProduct(catalog.products.find(p=>p.slug===slug||String(p.id)===slug)||null);}if(next==='category')setCategorySlug(decodeURIComponent(window.location.pathname.split('/').filter(Boolean).at(-1)||''));if(next==='policy')setPolicySlug(decodeURIComponent(window.location.pathname.split('/').filter(Boolean).at(-1)||''));window.scrollTo(0,0);};window.addEventListener('popstate',pop);return()=>window.removeEventListener('popstate',pop);},[catalog.products]);
  useEffect(() => { if(!toast)return; const t=setTimeout(()=>setToast(''),2400); return ()=>clearTimeout(t); },[toast]);
  const filtered = useMemo(() => catalog.products.filter(p => p.name?.toLowerCase().includes(query.toLowerCase()) && (selected === 'All' || !p.categories?.length || p.categories.some(c=>c.name === selected))),[catalog.products,query,selected]);
  const addToCart = (product,quantity=1,openDrawer=true) => {setCart(items=>{const found=items.find(item=>item.id===product.id);return found?items.map(item=>item.id===product.id?{...item,quantity:item.quantity+quantity}:{...item}):[...items,{...product,quantity}]});setToast(`${product.name} added to your bag`);if(openDrawer)setDrawerOpen(true);};
  const updateQty=(id,quantity)=>setCart(items=>quantity<1?items.filter(item=>item.id!==id):items.map(item=>item.id===id?{...item,quantity}:item));
  const removeFromCart=id=>setCart(items=>items.filter(item=>item.id!==id));
  const navigate=(next,path)=>{setPage(next);window.history.pushState({page:next},'',path);window.scrollTo({top:0,behavior:'smooth'});};
  const openProduct=product=>{setSelectedProduct(product);navigate('product',`/product/${product.slug||product.id}`);if(!product.description&&!product.attributes){fetch(`/gf-api/products/${product.id}`).then(response=>response.ok?response.json():null).then(details=>{if(details)setSelectedProduct(current=>current?.id===product.id?{...current,...details}:current);}).catch(()=>{});}};
  const goHome=()=>{setDrawerOpen(false);navigate('home','/');};
  const goCart=()=>{setDrawerOpen(false);navigate('cart','/cart');};
  const goCheckout=()=>{setDrawerOpen(false);navigate('checkout','/checkout');};
  const goAccount=()=>{setActive('account');navigate('account','/account');};
  const goStoreLocator=()=>navigate('store-locator','/store-locator');
  const goAllCategories=()=>navigate('categories','/categories');
  const goShop=()=>{setActive('shop');navigate('shop','/shop');};
  const openCategory=category=>{if(!category?.slug)return;setCategorySlug(category.slug);navigate('category',`/category/${encodeURIComponent(category.slug)}`);};
  const buyNow=(product,quantity)=>{addToCart(product,quantity,false);goCheckout();};
  const cartCount=cart.reduce((sum,item)=>sum+item.quantity,0);
  const visibleProducts = filtered;
  const homeProductSections=(storeConfig.productSections||[]).map((section,index)=>{
    const category=catalog.categories.find(item=>String(item.id)===String(section.categoryId));
    let products=visibleProducts;
    if(section.categoryId){
      const selectedCategoryExists=catalog.categories.some(category=>String(category.id)===String(section.categoryId));
      if(selectedCategoryExists)products=products.filter(product=>product.categories?.some(category=>String(category.id)===String(section.categoryId)));
    }
    products=sortSectionProducts(products,section.sort).slice(Number(section.offset)||0,(Number(section.offset)||0)+(Number(section.limit)||6));
    return {section,index,products,category};
  });
  const scrollShop = () => {document.querySelector('#shop')?.scrollIntoView({behavior:'smooth'}); setActive('shop');};
  const chooseCategory = label => {setSelected(label);setActive('categories');};
  return <div className="app-shell">
    <Header cartCount={cartCount} active={active} setActive={setActive} query={query} setQuery={setQuery} onCart={()=>setDrawerOpen(true)} onAccount={goAccount} onOpenProduct={openProduct} onStoreLocator={goStoreLocator} onTrackOrder={()=>setOrderTrackerOpen(true)} onShop={goShop} site={storeConfig.site} navigation={storeConfig.navigation}/>
    {page==='home'&&<main>
      <div className="hero-wrap wrap"><Hero config={storeConfig.hero}/></div>
      <div className="wrap"><ServiceStrip/><Categories categories={catalog.categories} products={catalog.products} onSelectCategory={openCategory} onAllCategories={goAllCategories}/>
        {catalogError&&catalog.products.length===0&&<CatalogLoadError onRetry={refreshCatalog}/>}
        {homeProductSections.map(({section,index,products,category})=><ProductRail key={section.id} section={{...section,...(query?{title:'Found your',accent:'search.',note:`A few good things for “${query}”.`}:{})}} sectionIndex={index} products={products} addToCart={addToCart} onOpen={openProduct} onViewAll={()=>category?openCategory(category):goShop()} emptyMessage={loading?'Finding your next favourite…':'No products found in this section yet.'}/>)}
        <div className="collection-strip"><div className="collection-content"><span className="section-kicker">A FEW THINGS WE LOVE</span><h2>Make space for<br/><em>the good stuff.</em></h2><p>From your desk to your downtime, the little things can make a big difference.</p><button className="button button--light" onClick={scrollShop}>Take a peek<span><ArrowUpRight size={16}/></span></button></div><div className="collection-photo"><img className="collection-img" src="https://images.unsplash.com/photo-1519389950473-47ba0277781c?auto=format&fit=crop&w=1500&q=85" alt="A bright, creative workspace" onError={e=>e.currentTarget.style.display="none"}/><div className="photo-label"><i/> A LITTLE INSPIRATION</div></div><span className="collection-seal">GOOD<br/>THINGS<br/>INSIDE <ArrowDownRight size={18}/></span></div>
        <OfferBanner onShop={scrollShop}/>
        <StoryAndFeatures/>
        <StoreSpotlight openLocator={goStoreLocator}/>
      </div>
    </main>}
    {page==='store-locator'&&<StoreLocatorPage goHome={goHome}/>}
    {page==='admin'&&<AdminDashboard/>}
    {page==='shop'&&<ShopPage products={catalog.products} categories={catalog.categories} addToCart={addToCart} openProduct={openProduct} goHome={goHome} loading={loading}/>}
    {page==='categories'&&<AllCategoriesPage categories={catalog.categories} products={catalog.products} openCategory={openCategory} goHome={goHome} loading={loading}/>}
    {page==='category'&&<CategoryPage category={catalog.categories.find(item=>item.slug===categorySlug)} categories={catalog.categories} products={catalog.products} addToCart={addToCart} openProduct={openProduct} openCategory={openCategory} goAllCategories={goAllCategories} goHome={goHome} loading={loading}/>}
    {page==='policy'&&<PolicyPage slug={policySlug} goHome={goHome} pages={storeConfig.pages}/>}
    {page==='product'&&selectedProduct&&<ProductPage product={selectedProduct} products={catalog.products} addToCart={addToCart} buyNow={buyNow} goBack={goHome}/>}
    {page==='cart'&&<CartPage cart={cart} updateQty={updateQty} remove={removeFromCart} checkout={goCheckout} shop={goHome}/>}
    {page==='checkout'&&<CheckoutPage cart={cart} user={user} shop={goHome} backToCart={goCart} onSubmitted={placed=>{setOrder(placed);try{sessionStorage.setItem('gf-last-order',JSON.stringify(placed));}catch{}if(placed.accountCreated&&placed.account)setUser(placed.account);setCart([]);navigate('success','/order-complete');}}/>}
    {page==='success'&&<OrderSuccess order={order} shop={goHome} openAccount={goAccount}/>}
    {page==='account'&&<AccountPage user={user} setUser={setUser} goHome={goHome}/>}
    <Footer config={storeConfig}/><MobileNav active={active} setActive={setActive} cartCount={cartCount} onAccount={goAccount} onShop={goShop}/><WhatsAppFloat/>
    {toast && <div className="toast"><span><Check size={15}/></span>{toast}</div>}
    {orderTrackerOpen&&<OrderTrackerDialog close={()=>setOrderTrackerOpen(false)}/>}
    <CartDrawer open={drawerOpen} close={()=>setDrawerOpen(false)} cart={cart} updateQty={updateQty} remove={removeFromCart} checkout={goCheckout} continueShopping={goHome}/>
  </div>;
}

createRoot(document.getElementById('root')).render(<React.StrictMode><App/></React.StrictMode>);


