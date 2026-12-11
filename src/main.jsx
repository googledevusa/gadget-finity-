import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ArrowDownRight, ArrowLeft, ArrowRight, ArrowUpRight, BadgeCheck, Check,
  ChevronDown, ChevronRight, CircleUserRound, Headphones, Heart, Laptop,
  MapPin, Menu, PackageCheck, Search, ShieldCheck, ShoppingBag, ShoppingCart,
  Sparkles, Truck, X,
} from 'lucide-react';
import { categories as categoryList, features, showcases } from './data.js';
import { CartDrawer, CartPage, CheckoutPage, OrderSuccess, ProductPage } from './shop-pages.jsx';
import AccountPage from './account-page.jsx';
import './styles.css';
import './shop-pages.css';

const FALLBACK_PHOTO = 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=850&q=82';
const money = value => value ? `৳ ${Number(value).toLocaleString('en-BD')}` : '';

function Brand({ footer = false }) {
  return <a className={`brand ${footer ? 'brand--footer' : ''}`} href="#home" aria-label="Gadget Finity home">
    <span className="brand-image"><img src="/assets/gadget-finity-logo.png" alt="" /></span>
    <span className="brand-word">Gadget<span>Finity</span><small>TECH FOR EVERY DAY</small></span>
  </a>;
}

function Header({ cartCount, active, setActive, query, setQuery, onCart, onAccount, onOpenProduct, wordpressMenu }) {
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
        const response = await fetch(`/api/search?q=${encodeURIComponent(term)}`);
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
  const fallbackNavItems = [['Home', 'home'], ['Shop all', 'shop'], ['Categories', 'categories'], ['Deals', 'deals'], ['Our story', 'story']];
  const navItems = wordpressMenu?.length ? wordpressMenu.map(item => {
    const label = item.label;
    const normalized = label.toLowerCase();
    const id = /home/.test(normalized) ? 'home' : /categor/.test(normalized) ? 'categories' : /deal|offer/.test(normalized) ? 'deals' : /story|about/.test(normalized) ? 'story' : /shop|product/.test(normalized) ? 'shop' : normalized.replace(/[^a-z0-9]+/g, '-');
    const localPath = item.internal && (item.path === '/' || /product-category/.test(item.path) || ['home','categories','deals','story','shop'].includes(id));
    const href = localPath
      ? (item.path === '/' ? '#home' : /product-category/.test(item.path) ? '#categories' : `#${id}`)
      : item.url;
    return { label, id, href, external: !localPath };
  }) : fallbackNavItems.map(([label, id]) => ({ label, id, href: `#${id}`, external: false }));
  return <>
    <div className="announcement" aria-label="Good tech. Free delivery on orders over ৳ 5,000"><div className="announcement-track"><div className="announcement-copy"><span>Good tech. Good days.</span><span className="announce-dot" /> Free delivery on orders over ৳ 5,000 <a href="#shop">Find your next favourite <ArrowUpRight size={12} /></a><span className="announcement-separator">✳</span></div><div className="announcement-copy" aria-hidden="true"><span>Good tech. Good days.</span><span className="announce-dot" /> Free delivery on orders over ৳ 5,000 <a href="#shop" tabIndex={-1}>Find your next favourite <ArrowUpRight size={12} /></a><span className="announcement-separator">✳</span></div></div></div>
    <header className="header" id="home">
      <div className="header-main wrap">
        <button className="icon-button mobile-menu" aria-label="Open menu" onClick={() => setMenuOpen(!menuOpen)}><Menu size={22} /></button>
        <Brand />
        <div className="search-wrap"><label className="searchbox"><Search size={17} /><input value={query} onFocus={() => setSearchFocused(true)} onBlur={() => setTimeout(() => setSearchFocused(false), 140)} onKeyDown={searchKeyDown} onChange={e => setQuery(e.target.value)} placeholder="What are you looking for?" aria-autocomplete="list" aria-expanded={searchFocused && suggestions.length > 0}/><kbd>⌘ K</kbd><button type="button" aria-label="Search" onClick={() => { if (suggestions[0]) chooseSuggestion(suggestions[0]); else setSearchFocused(true); }}><ArrowRight size={16}/></button></label>{searchResults()}</div>
        <div className="header-actions">
          <button className="icon-button search-toggle" aria-label="Open search" onClick={() => setSearchOpen(!searchOpen)}><Search size={21} /></button>
          <button className="icon-button wishlist" aria-label="Wishlist"><Heart size={20} /></button>
          <button className="icon-button account" aria-label="My account" onClick={onAccount}><CircleUserRound size={20} /></button>
          <button className="cart-button" onClick={onCart}><ShoppingBag size={19}/><span>Bag</span><b>{cartCount}</b></button>
        </div>
      </div>
      {searchOpen && <div className="mobile-search-wrap wrap"><div className="mobile-search"><Search size={18}/><input autoFocus value={query} onFocus={() => setSearchFocused(true)} onBlur={() => setTimeout(() => setSearchFocused(false), 140)} onKeyDown={searchKeyDown} onChange={e => setQuery(e.target.value)} placeholder="Search gadgets, brands, and more"/><button onClick={() => {setSearchOpen(false);setSearchFocused(false);}} aria-label="Close search"><X size={18}/></button></div>{searchResults(true)}</div>}
      <nav className={`nav wrap ${menuOpen ? 'nav--open' : ''}`}>
        {navItems.map((item, index) => <a key={`${item.id}-${index}`} className={active === item.id ? 'active' : ''} href={item.href} target={item.external ? '_blank' : undefined} rel={item.external ? 'noreferrer' : undefined} onClick={() => {if (!item.external) setActive(item.id); setMenuOpen(false);}}>{item.label}{item.id === 'categories' && <ChevronDown size={12}/>}</a>)}
        <span className="nav-spacer"/><span className="nav-note"><span/> Curated for your kind of day</span>
      </nav>
    </header>
  </>;
}

function Hero() {
  const [slide, setSlide] = useState(0);
  const current = showcases[slide];
  const change = step => setSlide(index => (index + step + showcases.length) % showcases.length);
  return <section className={`hero hero--${current.tone}`}>
    <div className="hero-image" style={{ '--hero-photo': `url('${current.image}')` }} />
    {current.video && <video className="hero-video" autoPlay muted loop playsInline preload="metadata" poster={current.image} aria-label="Close-up video of a person using a smartphone"><source src={current.video} type="video/mp4" /></video>}
    <div className="hero-wash" />
    <div className="hero-content">
      <span className="eyebrow"><i/> {current.eyebrow}</span>
      <h1>{current.title}<br/><em>{current.accent}</em></h1>
      <p>{current.text}</p>
      <a className="button button--light" href="#shop">{current.cta}<span><ArrowUpRight size={17}/></span></a>
      <span className="hero-tag"><Sparkles size={13}/>{current.tag}</span>
    </div>
    <div className="hero-bottom"><span>01 <i/> 03</span><div className="hero-dots">{showcases.map((s, i) => <button aria-label={`Go to slide ${i + 1}`} key={s.eyebrow} className={slide === i ? 'selected' : ''} onClick={() => setSlide(i)} />)}</div><div className="hero-arrows"><button onClick={() => change(-1)} aria-label="Previous slide"><ArrowLeft size={17}/></button><button onClick={() => change(1)} aria-label="Next slide"><ArrowRight size={17}/></button></div></div>
    <div className="hero-index">GF — 0{slide + 1}</div>
  </section>;
}

function ServiceStrip() {
  const items = [[PackageCheck,'Carefully picked','For quality that lasts'],[Truck,'Delivery that delivers','Across Bangladesh'],[ShieldCheck,'The genuine deal','Always authentic'],[Headphones,'A helping hand','Anytime you need']];
  return <section className="service-strip">{items.map(([Icon,title,text]) => <div className="service-item" key={title}><span className="service-icon"><Icon size={19}/></span><span><b>{title}</b><small>{text}</small></span></div>)}</section>;
}

function SectionHeading({ eyebrow, title, accent, note, link }) {
  return <div className="section-heading"><div><span className="section-kicker">{eyebrow}</span><h2>{title} <em>{accent}</em></h2>{note && <p>{note}</p>}</div>{link && <a className="text-link" href="#shop">{link}<ArrowUpRight size={15}/></a>}</div>;
}

function Categories({ active, setActive }) {
  return <section className="categories section-pad" id="categories">
    <SectionHeading eyebrow="A GOOD PLACE TO START" title="Find your" accent="thing." note="A few of our favourite corners of the store." link="All categories"/>
    <div className="category-grid">{categoryList.slice(0, 8).map((cat, i) => <button onClick={() => {setActive(cat.label); document.querySelector('#shop')?.scrollIntoView({behavior:'smooth'});}} className={`category-card category-${cat.color}`} key={cat.label}><span className="category-art"><b>{cat.icon}</b><i>0{i + 1}</i></span><span className="category-caption"><b>{cat.label}</b><ArrowUpRight size={15}/></span></button>)}</div>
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

function ProductRail({ title, accent, eyebrow, note, products, addToCart, onOpen, emptyMessage }) {
  const railId = `rail-${title.replace(/\W/g, '').toLowerCase()}`;
  const scroll = direction => document.getElementById(railId)?.scrollBy({left: direction * 320, behavior:'smooth'});
  return <section className="product-section" id={title === 'The good stuff' ? 'shop' : undefined}>
    <div className="rail-heading"><SectionHeading eyebrow={eyebrow} title={title} accent={accent} note={note} link="See everything"/><div className="rail-controls"><button onClick={() => scroll(-1)} aria-label="Scroll left"><ArrowLeft size={17}/></button><button onClick={() => scroll(1)} aria-label="Scroll right"><ArrowRight size={17}/></button></div></div>
    {products.length ? <div className="product-rail" id={railId}>{products.map((p,i) => <ProductCard key={p.id} product={p} index={i} addToCart={addToCart} onOpen={onOpen}/>)}</div> : <div className="empty-state"><span>✳</span><b>{emptyMessage || 'Good things are on their way.'}</b><small>Give us a little moment, or try another category.</small></div>}
  </section>;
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

function Footer() {
  return <footer className="footer" id="footer"><div className="footer-top"><div className="footer-brand-col"><Brand footer/><p>A good little place for good tech. Thoughtfully picked for wherever your day takes you.</p><div className="socials"><a href="#footer" aria-label="Instagram">ig</a><a href="#footer" aria-label="Facebook">f</a><a href="#footer" aria-label="TikTok">tk</a></div></div><div className="footer-col"><span>TAKE A LOOK</span><a href="#shop">Shop all</a><a href="#categories">Categories</a><a href="#deals">Good deals</a><a href="#story">Our story</a></div><div className="footer-col"><span>HERE TO HELP</span><a href="#footer">Delivery & returns</a><a href="#footer">FAQs</a><a href="#footer">Get in touch</a><a href="mailto:hello@gadgetfinity.store">hello@gadgetfinity.store</a></div><div className="newsletter"><span>THE GOOD STUFF, OCCASIONALLY</span><h3>A happy little note<br/>from us to you.</h3><form onSubmit={e=>{e.preventDefault();e.currentTarget.reset();}}><input placeholder="Your email address" type="email" required/><button aria-label="Subscribe"><ArrowRight size={17}/></button></form><small>No noise. Just lovely finds and the occasional good deal.</small></div></div><div className="footer-bottom"><span>© 2026 Gadget Finity. Made for the everyday.</span><span><a href="#footer">Privacy</a> <i/> <a href="#footer">Terms</a></span><a className="back-top" href="#home">Back to the top ↑</a></div></footer>;
}

function MobileNav({ active, setActive, cartCount, onAccount }) {
  const tabs = [[Laptop,'Home','home'],[Menu,'Shop','shop'],[Sparkles,'Deals','deals'],[CircleUserRound,'Account','account']];
  return <nav className="mobile-nav">{tabs.map(([Icon,label,id]) => <a href={id === 'account' ? '/account' : `#${id}`} onClick={e=>{setActive(id);if(id==='account'){e.preventDefault();onAccount();}}} className={active === id ? 'active' : ''} key={id}><span className="mobile-tab-icon"><Icon size={20}/>{id === 'shop' && cartCount > 0 && <b>{cartCount}</b>}</span><small>{label}</small></a>)}</nav>;
}

function ProductModal({ product, close, addToCart }) {
  if (!product) return null;
  const img = product.images?.[0]?.src || FALLBACK_PHOTO;
  return <div className="modal-backdrop" onMouseDown={e => e.target === e.currentTarget && close()}><div className="product-modal"><button className="modal-close" onClick={close} aria-label="Close"><X size={20}/></button><div className="modal-img"><img src={img} alt="" onError={e=>e.currentTarget.src=FALLBACK_PHOTO}/></div><div className="modal-details"><span className="section-kicker">{product.categories?.[0]?.name || 'A GADGET FINITY FIND'}</span><h2>{product.name}</h2><p>{product.short_description?.replace(/<[^>]*>/g,'') || 'A thoughtful little upgrade for your everyday. Reach out to us to check availability and current pricing.'}</p><strong>{money(product.price) || 'Price on request'}</strong><button className="button button--dark" onClick={() => {addToCart(product);close();}}><ShoppingBag size={17}/> Add to bag</button><a className="modal-permalink" href={product.permalink} target="_blank" rel="noreferrer">Product details at the store <ArrowUpRight size={14}/></a></div></div></div>;
}

function App() {
  const [catalog, setCatalog] = useState({products:[],categories:[]});
  const [wordpressMenu, setWordpressMenu] = useState(null);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState('All');
  const [active, setActive] = useState('home');
  const [cart, setCart] = useState(()=>{try{return JSON.parse(localStorage.getItem('gf-cart')||'[]')}catch{return []}});
  const pathPage=()=>window.location.pathname.startsWith('/product/')?'product':window.location.pathname==='/cart'?'cart':window.location.pathname==='/checkout'?'checkout':window.location.pathname==='/order-complete'?'success':window.location.pathname==='/account'?'account':'home';
  const [page, setPage] = useState(pathPage);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [order, setOrder] = useState(null);
  const [user, setUser] = useState(null);
  const [modal, setModal] = useState(null);
  const [toast, setToast] = useState('');
  useEffect(() => { fetch('/api/products').then(r=>{if(!r.ok)throw new Error();return r.json();}).then(data=>{setCatalog(data);if(window.location.pathname.startsWith('/product/')){const slug=decodeURIComponent(window.location.pathname.split('/').filter(Boolean).at(-1));setSelectedProduct(data.products.find(p=>p.slug===slug||String(p.id)===slug)||null);}}).catch(()=>{}).finally(()=>setLoading(false)); }, []);
  useEffect(() => { fetch('/api/menu').then(response=>{if(!response.ok)throw new Error();return response.json();}).then(data=>setWordpressMenu(data.items||[])).catch(()=>setWordpressMenu([])); }, []);
  useEffect(()=>{fetch('/api/account/me',{credentials:'same-origin'}).then(r=>r.ok?r.json():null).then(data=>{if(data?.customer)setUser(data.customer)}).catch(()=>{});},[]);
  useEffect(() => { localStorage.setItem('gf-cart',JSON.stringify(cart)); },[cart]);
  useEffect(() => { const open=e=>openProduct(e.detail); window.addEventListener('gf-open-product',open); return ()=>window.removeEventListener('gf-open-product',open); },[]);
  useEffect(() => { const pop=()=>{const next=pathPage();setPage(next);if(next==='product'){const slug=decodeURIComponent(window.location.pathname.split('/').filter(Boolean).at(-1));setSelectedProduct(catalog.products.find(p=>p.slug===slug||String(p.id)===slug)||null);}window.scrollTo(0,0);};window.addEventListener('popstate',pop);return()=>window.removeEventListener('popstate',pop);},[catalog.products]);
  useEffect(() => { if(!toast)return; const t=setTimeout(()=>setToast(''),2400); return ()=>clearTimeout(t); },[toast]);
  const filtered = useMemo(() => catalog.products.filter(p => p.name?.toLowerCase().includes(query.toLowerCase()) && (selected === 'All' || !p.categories?.length || p.categories.some(c=>c.name === selected))),[catalog.products,query,selected]);
  const addToCart = (product,quantity=1,openDrawer=true) => {setCart(items=>{const found=items.find(item=>item.id===product.id);return found?items.map(item=>item.id===product.id?{...item,quantity:item.quantity+quantity}:{...item}):[...items,{...product,quantity}]});setToast(`${product.name} added to your bag`);if(openDrawer)setDrawerOpen(true);};
  const updateQty=(id,quantity)=>setCart(items=>quantity<1?items.filter(item=>item.id!==id):items.map(item=>item.id===id?{...item,quantity}:item));
  const removeFromCart=id=>setCart(items=>items.filter(item=>item.id!==id));
  const navigate=(next,path)=>{setPage(next);window.history.pushState({page:next},'',path);window.scrollTo({top:0,behavior:'smooth'});};
  const openProduct=product=>{setSelectedProduct(product);navigate('product',`/product/${product.slug||product.id}`);};
  const goHome=()=>{setDrawerOpen(false);navigate('home','/');};
  const goCart=()=>{setDrawerOpen(false);navigate('cart','/cart');};
  const goCheckout=()=>{setDrawerOpen(false);navigate('checkout','/checkout');};
  const goAccount=()=>{setActive('account');navigate('account','/account');};
  const buyNow=(product,quantity)=>{addToCart(product,quantity,false);goCheckout();};
  const cartCount=cart.reduce((sum,item)=>sum+item.quantity,0);
  const visibleProducts = filtered;
  const scrollShop = () => {document.querySelector('#shop')?.scrollIntoView({behavior:'smooth'}); setActive('shop');};
  const chooseCategory = label => {setSelected(label);setActive('categories');};
  return <div className="app-shell">
    <Header cartCount={cartCount} active={active} setActive={setActive} query={query} setQuery={setQuery} onCart={()=>setDrawerOpen(true)} onAccount={goAccount} onOpenProduct={openProduct} wordpressMenu={wordpressMenu}/>
    {page==='home'&&<main>
      <div className="hero-wrap wrap"><Hero/></div>
      <div className="wrap"><ServiceStrip/><Categories active={selected} setActive={chooseCategory}/>
        <ProductRail eyebrow={loading ? 'JUST A MOMENT' : 'FROM OUR STORE'} title={query ? 'Found your' : 'The good'} accent={query ? 'search.' : 'stuff.'} note={query ? `A few good things for “${query}”.` : 'Little upgrades. Everyday essentials. Things you just have to have.'} products={visibleProducts.slice(0, 6)} addToCart={addToCart} onOpen={openProduct} emptyMessage={loading ? 'Finding your next favourite…' : 'No matches just yet. Try a different search.'}/>
        <div className="collection-strip"><div className="collection-content"><span className="section-kicker">A FEW THINGS WE LOVE</span><h2>Make space for<br/><em>the good stuff.</em></h2><p>From your desk to your downtime, the little things can make a big difference.</p><button className="button button--light" onClick={scrollShop}>Take a peek<span><ArrowUpRight size={16}/></span></button></div><div className="collection-photo"><img className="collection-img" src="https://images.unsplash.com/photo-1519389950473-47ba0277781c?auto=format&fit=crop&w=1500&q=85" alt="A bright, creative workspace" onError={e=>e.currentTarget.style.display="none"}/><div className="photo-label"><i/> A LITTLE INSPIRATION</div></div><span className="collection-seal">GOOD<br/>THINGS<br/>INSIDE <ArrowDownRight size={18}/></span></div>
        <ProductRail eyebrow="A LITTLE OF EVERYTHING" title="More good" accent="finds." note="A little something for the things you love doing." products={visibleProducts.slice(6, 12)} addToCart={addToCart} onOpen={openProduct} emptyMessage={loading ? 'Loading our other little finds…' : 'More new arrivals are on the way.'}/>
        <OfferBanner onShop={scrollShop}/>
        <StoryAndFeatures/>
      </div>
    </main>}
    {page==='product'&&selectedProduct&&<ProductPage product={selectedProduct} products={catalog.products} addToCart={addToCart} buyNow={buyNow} goBack={goHome}/>}
    {page==='cart'&&<CartPage cart={cart} updateQty={updateQty} remove={removeFromCart} checkout={goCheckout} shop={goHome}/>}
    {page==='checkout'&&<CheckoutPage cart={cart} user={user} shop={goHome} backToCart={goCart} onSubmitted={placed=>{setOrder(placed);if(placed.accountCreated&&placed.account)setUser(placed.account);setCart([]);navigate('success','/order-complete');}}/>}
    {page==='success'&&<OrderSuccess order={order} shop={goHome} openAccount={goAccount}/>}
    {page==='account'&&<AccountPage user={user} setUser={setUser} goHome={goHome}/>}
    <Footer/><MobileNav active={active} setActive={setActive} cartCount={cartCount} onAccount={goAccount}/>
    {toast && <div className="toast"><span><Check size={15}/></span>{toast}</div>}
    <CartDrawer open={drawerOpen} close={()=>setDrawerOpen(false)} cart={cart} updateQty={updateQty} remove={removeFromCart} checkout={goCheckout} continueShopping={goHome}/>
  </div>;
}

createRoot(document.getElementById('root')).render(<React.StrictMode><App/></React.StrictMode>);


