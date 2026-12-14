import React, { useEffect, useState } from 'react';
import { ArrowRight, Check, ChevronDown, ChevronRight, CircleUserRound, LockKeyhole, LogOut, PackageCheck, ShoppingBag } from 'lucide-react';
import './account-page.css';

const amount=order=>`${order.currency==='BDT'?'৳ ':`${order.currency||''} `}${Number(order.total||0).toLocaleString('en-BD')}`;
const pretty=value=>String(value||'pending').replace(/[-_]/g,' ').replace(/\b\w/g,c=>c.toUpperCase());

export default function AccountPage({user,setUser,goHome}) {
  const [email,setEmail]=useState('');
  const [password,setPassword]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [orders,setOrders]=useState([]);
  const [ordersLoading,setOrdersLoading]=useState(false);
  const [openOrder,setOpenOrder]=useState(null);
  const [editName,setEditName]=useState(false);
  const [firstName,setFirstName]=useState('');
  const [lastName,setLastName]=useState('');
  const [newPassword,setNewPassword]=useState('');
  const [profileMessage,setProfileMessage]=useState('');

  useEffect(()=>{
    if(!user)return;
    let active=true;
    setOrdersLoading(true);
    fetch('/gf-api/account/orders',{credentials:'same-origin'}).then(async response=>{
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||'Could not load your orders.');
      if(active)setOrders(data.orders||[]);
    }).catch(reason=>{if(active)setError(reason.message);}).finally(()=>{if(active)setOrdersLoading(false);});
    return()=>{active=false;};
  },[user]);

  const login=async event=>{
    event.preventDefault();setBusy(true);setError('');
    try{
      const response=await fetch('/gf-api/account/login',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password})});
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||'Could not sign in.');
      setUser(data.customer);setPassword('');
    }catch(reason){setError(reason.message);}finally{setBusy(false);}
  };
  const logout=async()=>{
    await fetch('/gf-api/account/logout',{method:'POST',credentials:'same-origin'}).catch(()=>{});
    setOrders([]);setUser(null);setError('');
  };
  const updateName=async event=>{
    event.preventDefault();setBusy(true);setProfileMessage('');setError('');
    try{
      const response=await fetch('/gf-api/account/profile',{method:'PATCH',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({first_name:firstName,last_name:lastName})});
      const data=await response.json();if(!response.ok)throw new Error(data.error||'Could not update your name.');
      setUser(data.customer);setEditName(false);setProfileMessage('Your name has been updated.');
    }catch(reason){setError(reason.message);}finally{setBusy(false);}
  };
  const updatePassword=async event=>{
    event.preventDefault();setBusy(true);setProfileMessage('');setError('');
    try{
      const response=await fetch('/gf-api/account/password',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:newPassword})});
      const data=await response.json();if(!response.ok)throw new Error(data.error||'Could not update your password.');
      setUser(data.customer);setNewPassword('');setProfileMessage('Your password has been updated.');
    }catch(reason){setError(reason.message);}finally{setBusy(false);}
  };

  return <main className="shop-page account-page">
    <div className="account-topline"><span className="account-mark"><CircleUserRound size={18}/></span><span>GADGET FINITY ACCOUNT</span></div>
    {!user?<section className="account-login-card"><span className="shop-overline">WELCOME BACK</span><h1>Good to <em>see you.</em></h1><p>Sign in with your WordPress store account to see your orders.</p><form onSubmit={login}><label>Email address<input type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)}/></label><label>Password<input type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/></label>{error&&<div className="account-error">{error}</div>}<button className="shop-primary account-submit" disabled={busy}>{busy?'Signing in…':'Sign in'} <ArrowRight size={16}/></button></form><div className="account-login-note"><LockKeyhole size={14}/> Your password is checked by WordPress and is never stored by this storefront.</div></section>:<>
      <section className="account-welcome"><div><span className="shop-overline">YOUR LITTLE CORNER</span><h1>Hello, <em>{user.first_name||user.username||'there'}.</em></h1><p>{user.email}</p></div><button className="account-logout" onClick={logout}><LogOut size={15}/> Sign out</button></section>
      <section className="account-profile"><div className="profile-icon"><CircleUserRound size={22}/></div><div><span className="shop-overline">ACCOUNT DETAILS</span><b>{[user.first_name,user.last_name].filter(Boolean).join(' ')||user.username}</b><small>{user.email}</small>{user.billing?.phone&&<small>{user.billing.phone}</small>}</div><span className="profile-connected"><Check size={13}/> WordPress account</span></section>
      <section className="account-settings"><div className="account-settings-head"><span className="shop-overline">PROFILE SETTINGS</span><h2>Manage your account</h2></div>
        {profileMessage&&<div className="account-success-message">{profileMessage}</div>}{error&&<div className="account-error account-settings-error">{error}</div>}
        <div className="account-setting-row"><div><b>Your name</b><small>Update the name saved to your WordPress account.</small></div><button className="account-setting-button" onClick={()=>{setFirstName(user.first_name||'');setLastName(user.last_name||'');setEditName(!editName);setError('');}}> {editName?'Cancel':'Edit name'}</button></div>
        {editName&&<form className="account-settings-form" onSubmit={updateName}><label>First name<input required value={firstName} onChange={e=>setFirstName(e.target.value)}/></label><label>Last name<input required value={lastName} onChange={e=>setLastName(e.target.value)}/></label><button className="shop-primary" disabled={busy}>{busy?'Saving…':'Save name'}</button></form>}
        <form className="account-setting-row account-password-row" onSubmit={updatePassword}><div><b>Change password</b><small>Choose a new password with at least 8 characters.</small></div><label className="account-new-password"><span>New password</span><input type="password" autoComplete="new-password" minLength={8} required value={newPassword} onChange={e=>setNewPassword(e.target.value)} placeholder="At least 8 characters"/></label><button className="account-setting-button" disabled={busy||newPassword.length<8}>{busy?'Saving…':'Update password'}</button></form>
      </section>
      <section className="account-orders"><div className="account-orders-heading"><div><span className="shop-overline">FROM WOOCOMMERCE</span><h2>Your orders</h2></div><span className="orders-count">{orders.length} {orders.length===1?'order':'orders'}</span></div>
        {ordersLoading?<div className="account-empty"><PackageCheck size={23}/>Loading your orders…</div>:orders.length===0?<div className="account-empty"><ShoppingBag size={25}/><b>No orders here yet.</b><span>Your Gadget Finity orders will show up here.</span><button className="shop-primary" onClick={goHome}>Explore the store <ArrowRight size={15}/></button></div>:<div className="orders-list">{orders.map(order=><article className="account-order" key={order.id}><button className="account-order-toggle" onClick={()=>setOpenOrder(openOrder===order.id?null:order.id)}><span className="order-box-icon"><PackageCheck size={19}/></span><span className="order-main"><b>Order #{order.number||order.id}</b><small>{new Date(order.date_created_gmt||order.date_created).toLocaleDateString('en-BD',{year:'numeric',month:'short',day:'numeric'})} · {order.line_items?.length||0} items</small></span><span className={`order-status status-${order.status}`}>{pretty(order.status)}</span><strong>{amount(order)}</strong>{openOrder===order.id?<ChevronDown size={17}/>:<ChevronRight size={17}/>}</button>{openOrder===order.id&&<div className="order-detail"><div className="order-detail-items">{(order.line_items||[]).map(item=><div key={item.id}><span>{item.name} <small>× {item.quantity}</small></span><b>{amount({total:item.total,currency:order.currency})}</b></div>)}</div><div className="order-detail-foot"><span>Payment: {pretty(order.payment_method_title||order.payment_method)}</span><span>Status: {pretty(order.status)}</span></div>{order.billing?.address_1&&<small className="order-address">Delivering to {order.billing.address_1}, {order.billing.city}</small>}</div>}</article>)}</div>}
      </section>
    </>}
  </main>;
}
