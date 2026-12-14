import React from 'react';
import { ArrowLeft, ArrowRight, FileText, Phone } from 'lucide-react';
import './policy-pages.css';

const phone = '+88019 5913 0037';
const policies = {
  'return-policy': {
    title: 'Return Policy', eyebrow: 'A CLEAR, FAIR WAY TO SORT THINGS OUT', intro: 'If something is not right with your Gadget Finity order, contact us promptly so we can review it and guide you through the next steps.',
    sections: [
      { title: 'When to contact us', body: <>Please report a wrong, damaged, incomplete, or apparently faulty delivery within <strong>72 hours of receipt</strong>. Include your order number, the product name, a description of the issue, and clear photos or video. This gives our team a chance to review the item and delivery details.</> },
      { title: 'Return condition and eligibility', body: <>A return must be approved by Gadget Finity before an item is sent back. Keep the product, original packaging, included accessories, serial or IMEI labels, invoice, and any promotional items together. Eligibility depends on the product, its condition, the reason for return, and any terms shown on the product listing or invoice. Used, damaged-after-delivery, altered, or incomplete items may not qualify. Products with hygiene, software activation, personalization, or final-sale restrictions may have limited return eligibility where disclosed at purchase.</> },
      { title: 'How to request a return', body: <>Call us at <a href="tel:+8801959130037">{phone}</a> with your order number and the reason for the request. Wait for return instructions before shipping or handing over a product. We may ask for an uninterrupted unboxing recording when investigating a delivery or product-condition concern; keep one if available.</> },
      { title: 'Return delivery and inspection', body: <>We will confirm the return method and destination after approving the request. If the return is needed because we sent the wrong item or the item arrived damaged, we will explain how return delivery costs are handled. For other approved returns, any return-delivery cost will be confirmed with you before you send the product. A return is not complete until the item has been received and inspected.</> },
    ],
  },
  'refund-policy': {
    title: 'Refund Policy', eyebrow: 'REFUNDS, EXPLAINED', intro: 'Refunds are considered for eligible cancellations, approved returns, and orders Gadget Finity cannot fulfil. We will confirm the applicable amount and process before issuing a refund.',
    sections: [
      { title: 'When a refund may be available', body: <>A refund may be considered when an eligible order is cancelled before dispatch, a return is approved after inspection, or Gadget Finity is unable to supply or deliver an order. An advance payment is not automatically refundable in every circumstance; eligibility depends on the order status, product terms, and the reason for cancellation or return.</> },
      { title: 'Refund method', body: <>Approved refunds are normally sent to the original payment method. If that method cannot receive the refund, our team will agree an available alternative with you before processing it. Cash-on-delivery orders that have not been paid do not have a product payment to refund.</> },
      { title: 'Processing time', body: <>After an approved refund is initiated, the time for funds to appear depends on the bank, mobile financial service, card processor, or other payment provider. We will share the processing status and any reference details available to us. Provider processing time is outside Gadget Finity’s control.</> },
      { title: 'Delivery charges and partial refunds', body: <>Whether delivery charges, payment fees, or only part of an order are refundable depends on why the order was cancelled and which items are eligible. We will explain any deduction before completing the refund.</> },
      { title: 'Request help', body: <>For a refund or cancellation update, contact us at <a href="tel:+8801959130037">{phone}</a> and provide your order number and payment details (never share your password or full card credentials).</> },
    ],
  },
  'delivery-terms-and-conditions': {
    title: 'Delivery Terms & Conditions', eyebrow: 'FROM OUR STORE TO YOUR DOOR', intro: 'We deliver across Bangladesh. Delivery availability, charges, and the expected timeframe are confirmed for each order before it is processed.',
    sections: [
      { title: 'Delivery charges', body: <>The checkout calculates the base delivery charge from the selected district: <strong>৳80 for Dhaka</strong> and <strong>৳120 for other listed districts</strong>. If a product, delivery area, courier requirement, or order condition changes the charge, we will contact you and confirm the total before dispatch.</> },
      { title: 'Order confirmation and delivery estimates', body: <>An order confirmation means we have received your request; it is not a guarantee that every product is immediately available. We may contact you to confirm availability, price, delivery details, or payment. Any delivery estimate shared with you is an estimate and can be affected by stock, courier operations, weather, public holidays, or other events outside our control.</> },
      { title: 'Your delivery details', body: <>Provide a complete address, a valid 11-digit Bangladesh mobile number, and a district selection that matches the destination. Keep your phone available for order verification and courier coordination. Please check the parcel and product when it arrives and contact us promptly if it appears damaged, incomplete, or incorrect.</> },
      { title: 'Failed or delayed delivery', body: <>If delivery is delayed or a courier cannot reach you, contact us at <a href="tel:+8801959130037">{phone}</a>. A new delivery attempt, address change, or additional courier charge may require confirmation. We will contact you before applying an additional charge.</> },
      { title: 'Pre-orders and products needing confirmation', body: <>Pre-order timelines and payment requirements vary by product and will be confirmed by our team. If a product price or availability needs confirmation, we may hold the order for your approval before fulfilment.</> },
    ],
  },
  'warranty-policy': {
    title: 'Terms & Conditions of Warranty Claim for Smart Devices', eyebrow: 'WARRANTY SUPPORT', intro: 'Warranty coverage is product-specific. The product listing, invoice, warranty card, and the manufacturer or supplier terms determine the coverage and claim process for your purchase.',
    sections: [
      { title: 'Check your warranty at purchase', body: <>Before ordering, review the product listing for the warranty provider, coverage period, and any exclusions. Not every product includes a warranty. Keep your Gadget Finity invoice, warranty card, packaging, serial or IMEI information, and included accessories for as long as coverage applies.</> },
      { title: 'Starting a warranty claim', body: <>Contact Gadget Finity at <a href="tel:+8801959130037">{phone}</a> and provide your order or invoice number, product model, serial or IMEI number, a description of the issue, and photos or video if requested. Do not send a device to a service centre until we have confirmed the correct process and destination.</> },
      { title: 'Assessment and service', body: <>A claim may require inspection or diagnosis by the manufacturer, authorised service provider, or supplier. The available remedy depends on the applicable warranty terms and assessment result. Repair parts, replacement availability, service charges, and turnaround time can vary; we will explain any known cost or next step before proceeding.</> },
      { title: 'Common coverage limits', body: <>Warranty terms commonly exclude damage caused by drops, liquid, misuse, unauthorised repair or modification, improper charging, normal wear, or external events. These examples do not replace the terms for your specific product. Cosmetic condition, included accessories, software, and consumables may have separate or no coverage where the product terms say so.</> },
      { title: 'Visible condition and unboxing', body: <>Please check the product model, serial or IMEI, included items, and visible condition promptly after delivery. Keep an unboxing recording when possible. Report a delivery-condition concern within 72 hours so we can review it under the Return Policy.</> },
    ],
  },
  'privacy-policy': {
    title: 'Privacy Policy', eyebrow: 'YOUR INFORMATION, HANDLED WITH CARE', intro: <>This policy describes how Gadget Finity uses information when you visit <a href="https://gadgetfinity.store/">gadgetfinity.store</a>, contact us, place an order, or create an account.</>,
    sections: [
      { title: 'Information you provide', body: <>We may collect the details needed to respond to you and process an order, such as your name, email address, phone number, delivery and billing address, order contents, and account information. Payment details may be handled by the payment provider you choose; do not send full card details or account passwords to us by message or phone.</> },
      { title: 'How we use information', body: <>We use information to provide the store, confirm and fulfil orders, arrange delivery, manage customer accounts, provide support, prevent misuse, and meet record-keeping obligations. If you contact us, we use the details you share to respond to your request.</> },
      { title: 'Store systems and service providers', body: <>Our storefront uses WordPress and WooCommerce to manage products, customer accounts, and orders. We may share the information needed for a specific service with payment processors, couriers, hosting and technical providers, or other parties involved in fulfilling your request. Those providers may process information under their own privacy terms.</> },
      { title: 'Cookies and local storage', body: <>The website may use cookies or browser storage to keep essential functions working, such as your shopping bag, sign-in session, and site preferences. You can manage cookies through your browser; disabling them may affect some store features.</> },
      { title: 'Retention and security', body: <>We keep information for as long as needed to provide the service, manage orders and support, and maintain appropriate business records. We use reasonable safeguards for the information we handle, but no internet transmission or storage system can be guaranteed completely secure.</> },
      { title: 'Your choices and questions', body: <>You may contact us to ask about, correct, or request deletion of personal information associated with your account, subject to information we need to retain for orders or other obligations. Call <a href="tel:+8801959130037">{phone}</a>. We may update this policy when our services or practices change; the current version will be posted on this page.</> },
    ],
  },
};

const plainText = node => {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(plainText).join('');
  if (React.isValidElement(node)) return plainText(node.props.children);
  return '';
};
export const policyPageDefaults = Object.fromEntries(Object.entries(policies).map(([slug, page]) => [slug, {
  title: page.title, intro: plainText(page.intro),
  sections: page.sections.map(section => ({ title: section.title, body: plainText(section.body) })),
}]));
export const policyLinks = [
  ['Return Policy', 'return-policy'],
  ['Refund Policy', 'refund-policy'],
  ['Delivery Terms & Conditions', 'delivery-terms-and-conditions'],
  ['Warranty Claim Terms', 'warranty-policy'],
  ['Privacy Policy', 'privacy-policy'],
];

export function PolicyPage({ slug, goHome, pages = {} }) {
  const fallback = policies[slug] || policies['return-policy'];
  const saved = pages[slug];
  const hasSavedContent = saved && (saved.title && saved.title !== slug || saved.intro || saved.sections?.length);
  const policy = hasSavedContent ? { ...fallback, ...saved } : fallback;
  return <main className="policy-page">
    <div className="policy-hero"><div className="policy-hero-inner"><a className="policy-back" href="/" onClick={event=>{event.preventDefault();goHome();}}><ArrowLeft size={15}/> Back to Gadget Finity</a><span className="policy-hero-kicker"><FileText size={14}/> GADGET FINITY · CUSTOMER POLICIES</span><h1>{policy.title}</h1><p>{policy.intro}</p></div></div>
    <div className="policy-layout"><aside className="policy-nav"><span>POLICIES</span>{policyLinks.map(([label,key])=><a className={slug===key?'active':''} href={`/page/${key}`} key={key}>{label}<ArrowRight size={13}/></a>)}<a className="policy-phone" href="tel:+8801959130037"><Phone size={14}/>{phone}</a></aside><article className="policy-content"><div className="policy-updated">GADGET FINITY <i/> POLICY INFORMATION <i/> LAST UPDATED 11 DECEMBER 2026</div>{policy.sections.map((section,index)=><section className="policy-section" key={`${section.title}-${index}`}><span className="policy-section-number">{String(index+1).padStart(2,'0')}</span><div><h2>{section.title}</h2><p>{section.body}</p></div></section>)}<div className="policy-contact"><div><span>NEED A HAND?</span><b>Talk to Gadget Finity</b><small>Have a question about an order or one of these policies?</small></div><a href="tel:+8801959130037">Call {phone} <ArrowRight size={15}/></a></div><p className="policy-site">These pages describe Gadget Finity’s current store practices. Product-specific terms shown at checkout, on the product listing, or on your invoice also apply. For help, contact us at <a href="https://gadgetfinity.store/">gadgetfinity.store</a>.</p></article></div>
  </main>;
}
