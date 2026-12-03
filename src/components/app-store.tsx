import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { MarketProduct } from '@/components/market-ui';
import { api, ApiError, mediaUrl, setToken } from '@/lib/api';
import { isRejectedToken, restoreSession } from '@/lib/session';

export type Address = { id: number; label: string; details: string; isDefault: boolean };
export type Payment = { id: number; label: string; details: string; isDefault: boolean };
export type TeamMember = { id: number; name: string; role: string };
export type Location = { id: number; label: string; details: string; isDefault: boolean };
export type FarmDocument = { id: number; name: string; details: string; status: 'Verified' | 'Pending' };
export type CartItem = { id: number; name: string; unit: string; price: number; quantity: number };
export type VendorProduct = { id:number; name:string; category:string; price:string; unit:string; stock:string; description:string };
type User = { id:number; full_name:string; phone:string; email:string|null; role:'buyer'|'vendor'; is_phone_verified:number };
type ApiProduct = { id:number; name:string; price:string; selling_unit:string; category_name?:string|null; farm_name:string; image_url?:string|null; farming_method?:string|null; quality_tag?:string|null; latitude?:string|null; longitude?:string|null };
type AppStore = {
  ready:boolean; loading:boolean; error:string|null; sessionError:string|null; needsVendorOnboarding:boolean; user:User|null; marketProducts:MarketProduct[]; refresh:()=>Promise<void>; signIn:(identity:string,password:string)=>Promise<User>; register:(fullName:string,phone:string,password:string,role:'buyer'|'vendor')=>Promise<User>; signOut:()=>Promise<void>;
  addresses:Address[]; addAddress:(label:string,details:string)=>Promise<void>; removeAddress:(id:number)=>Promise<void>; setDefaultAddress:(id:number)=>Promise<void>;
  payments:Payment[]; addPayment:(label:string,details:string)=>Promise<void>; removePayment:(id:number)=>Promise<void>; setDefaultPayment:(id:number)=>Promise<void>;
  team:TeamMember[]; removeTeamMember:(id:number)=>Promise<void>;
  locations:Location[]; addLocation:(label:string,details:string)=>Promise<void>; removeLocation:(id:number)=>Promise<void>; setDefaultLocation:(id:number)=>Promise<void>;
  documents:FarmDocument[]; removeDocument:(id:number)=>Promise<void>;
  payoutAccount:string;
  cart:CartItem[]; addCartItem:(name:string,unit:string,price:number,quantity:number)=>Promise<void>; updateCartQuantity:(id:number,quantity:number)=>Promise<void>; removeCartItem:(id:number)=>Promise<void>; cartNote:string; setCartNote:(value:string)=>Promise<void>;
  deliveryWindow:string; setDeliveryWindow:(value:string)=>void; placeOrder:()=>Promise<string>; lastOrderItems:CartItem[];
  marketDistance:string; marketMethods:string[]; setMarketFilters:(distance:string,methods:string[])=>void;
  vendorProducts:VendorProduct[];
  savedProducts:string[]; toggleSavedProduct:(name:string)=>Promise<void>;
  buyerProfile:{name:string;phone:string;email:string}; updateBuyerProfile:(profile:{name:string;phone:string;email:string})=>Promise<void>; farmProfile:{farm:string;owner:string;bio:string}; updateFarmProfile:(profile:{farm:string;owner:string;bio:string})=>Promise<void>;
  verificationCode:string|null; clearVerificationCode:()=>void; passwordReset:{phone:string;code:string|null}|null; requestPasswordReset:(phone:string)=>Promise<void>; clearPasswordReset:()=>void;
  notificationSettings:boolean[]; toggleNotification:(index:number)=>Promise<void>;
};

const StoreContext=createContext<AppStore|null>(null);
const preferenceKeys=['order_updates','messages','market_updates','offers'];
const asNumber=(value:string|number)=>Number(value)||0;
const displayUnit=(value:string)=>value.replace(/^per\s+/,'');
const mapProduct=(product:ApiProduct):MarketProduct=>({id:product.id,name:product.name,farm:product.farm_name,price:`EGP ${asNumber(product.price)} / ${displayUnit(product.selling_unit)}`,image:mediaUrl(product.image_url),tag:product.quality_tag??'Fresh from the farm',category:product.category_name??'Other',distance:0,method:product.farming_method??'Farm grown',location:{latitude:asNumber(product.latitude??0),longitude:asNumber(product.longitude??0)}});

export function AppStoreProvider({children}:{children:ReactNode}) {
  const sessionGeneration=useRef(0);
  const [verificationCode,setVerificationCode]=useState<string|null>(null);
  const [passwordReset,setPasswordReset]=useState<{phone:string;code:string|null}|null>(null);
  const clearVerificationCode=useCallback(()=>setVerificationCode(null),[]);
  const clearPasswordReset=useCallback(()=>setPasswordReset(null),[]);
  const requestPasswordReset=useCallback(async(phone:string)=>{setPasswordReset(null);await api('auth/forgot-password',{method:'POST',authenticated:false,body:{phone},onVerificationCode:(code)=>setPasswordReset({phone,code})});},[]);
  const [ready,setReady]=useState(false); const [loading,setLoading]=useState(false); const [error,setError]=useState<string|null>(null); const [sessionError,setSessionError]=useState<string|null>(null); const [needsVendorOnboarding,setNeedsVendorOnboarding]=useState(false); const [user,setUser]=useState<User|null>(null);
  const [marketProducts,setMarketProducts]=useState<MarketProduct[]>([]); const [addresses,setAddresses]=useState<Address[]>([]); const [payments,setPayments]=useState<Payment[]>([]); const [team,setTeam]=useState<TeamMember[]>([]); const [locations,setLocations]=useState<Location[]>([]); const [documents,setDocuments]=useState<FarmDocument[]>([]); const [payoutAccount,setPayoutAccountState]=useState(''); const [cart,setCart]=useState<CartItem[]>([]); const [cartNote,setCartNoteState]=useState(''); const [lastOrderItems,setLastOrderItems]=useState<CartItem[]>([]); const [savedProducts,setSavedProducts]=useState<string[]>([]); const [vendorProducts,setVendorProducts]=useState<VendorProduct[]>([]);
  const [deliveryWindow,setDeliveryWindow]=useState('Choose a delivery window'); const [marketDistance,setMarketDistance]=useState('Any distance'); const [marketMethods,setMarketMethods]=useState<string[]>([]); const [buyerProfile,setBuyerProfile]=useState({name:'',phone:'',email:''}); const [farmProfile,setFarmProfile]=useState({farm:'',owner:'',bio:''}); const [notificationSettings,setNotificationSettings]=useState([true,true,true,true]);

  const run=useCallback(async (task:()=>Promise<void>)=>{const generation=sessionGeneration.current;try{setError(null);await task();}catch(caught){if(generation!==sessionGeneration.current)return;const message=caught instanceof ApiError?caught.message:'Unable to connect to Refa3y.';setError(message);if(isRejectedToken(caught)){const invalidGeneration=++sessionGeneration.current;try{await setToken(null);if(invalidGeneration===sessionGeneration.current)setUser(null);}finally{if(invalidGeneration===sessionGeneration.current){setLoading(false);setReady(true);}}}}},[]);
  const loadPublic=useCallback(async()=>{const result=await api<{items:ApiProduct[]}>('catalog/products',{authenticated:false});setMarketProducts(result.items.map(mapProduct));},[]);
  const loadAccount=useCallback(async()=>{
    const generation=sessionGeneration.current;
    const profile=await api<User>('profile/get');
    if(generation!==sessionGeneration.current)return;
    setUser(profile);setBuyerProfile({name:profile.full_name,phone:profile.phone,email:profile.email??''});
    const preferences=await api<Array<{preference_key:string;is_enabled:number}>>('preferences/list');
    if(generation!==sessionGeneration.current)return;
    setNotificationSettings(preferenceKeys.map(key=>preferences.find(item=>item.preference_key===key)?.is_enabled!==0));
    if(profile.role==='buyer'){
      const [saved,cartData,addressRows,paymentRows]=await Promise.all([api<Array<{name:string}>>('saved/list'),api<{note:string|null;items:Array<{id:number;name:string;selling_unit:string;unit_price:string;quantity:string}>}>('cart/get'),api<Array<{id:number;label:string;address_text:string;is_default:number}>>('addresses/list'),api<Array<{id:number;display_label:string;method_type:string;card_last_four?:string;card_expiry_month?:number;card_expiry_year?:number;is_default:number}>>('payments/list')]);
      if(generation!==sessionGeneration.current)return;
      setSavedProducts(saved.map(item=>item.name));setCart(cartData.items.map(item=>({id:item.id,name:item.name,unit:displayUnit(item.selling_unit),price:asNumber(item.unit_price),quantity:asNumber(item.quantity)})));setCartNoteState(cartData.note??'');setAddresses(addressRows.map(row=>({id:row.id,label:row.label,details:row.address_text,isDefault:!!row.is_default})));setPayments(paymentRows.map(row=>({id:row.id,label:row.display_label,details:row.method_type==='cash_on_delivery'?'Pay when your order arrives':`Ending in ${row.card_last_four??'••••'}${row.card_expiry_month?` · ${String(row.card_expiry_month).padStart(2,'0')}/${String(row.card_expiry_year).slice(-2)}`:''}`,isDefault:!!row.is_default})));
    }else{
      const [farm,products,locationRows,teamRows,documentRows,payout]=await Promise.all([api<{name:string;public_description?:string|null}>('farm/get'),api<Array<{id:number;name:string;category_name?:string|null;price:string;selling_unit:string;stock_quantity:string;stock_unit:string;description?:string|null}>>('vendor/products'),api<Array<{id:number;label:string;address_text:string;is_default:number}>>('farm/locations'),api<Array<{id:number;full_name:string;role:string}>>('team/list'),api<Array<{id:number;document_name:string;status:string;created_at:string}>>('documents/list'),api<{account?:{bank_name:string;account_last_four:string}|null}>('payouts/list')]);
      if(generation!==sessionGeneration.current)return;
      setFarmProfile({farm:farm.name,owner:profile.full_name,bio:farm.public_description??''});setVendorProducts(products.map(row=>({id:row.id,name:row.name,category:row.category_name??'Other',price:String(asNumber(row.price)),unit:row.selling_unit,stock:`${row.stock_quantity} ${row.stock_unit}`,description:row.description??''})));setLocations(locationRows.map(row=>({id:row.id,label:row.label,details:row.address_text,isDefault:!!row.is_default})));setTeam(teamRows.map(row=>({id:row.id,name:row.full_name,role:row.role.replaceAll('_',' ')})));setDocuments(documentRows.map(row=>({id:row.id,name:row.document_name,details:row.created_at,status:row.status==='verified'?'Verified':'Pending'})));setPayoutAccountState(payout.account?`${payout.account.bank_name} account ending in ${payout.account.account_last_four}`:'No payout account');
    }
  },[]);
  const refresh=useCallback(async()=>{let generation=sessionGeneration.current;setLoading(true);try{setError(null);setSessionError(null);const result=await restoreSession(loadAccount,loadPublic,()=>generation===sessionGeneration.current);if(generation!==sessionGeneration.current)return;if(result.invalidSession){generation=++sessionGeneration.current;setUser(null);}setNeedsVendorOnboarding(result.needsVendorOnboarding);setSessionError(result.sessionError);setError(result.error);}finally{if(generation===sessionGeneration.current){setLoading(false);setReady(true);}}},[loadAccount,loadPublic]);
  useEffect(()=>{const timer=setTimeout(()=>{void refresh();},0);return()=>clearTimeout(timer);},[refresh]);
  const signIn=useCallback(async(identity:string,password:string)=>{sessionGeneration.current++;setVerificationCode(null);setPasswordReset(null);const result=await api<{token:string;user:User}>('auth/login',{method:'POST',authenticated:false,body:{identity,password}});await setToken(result.token);setUser(result.user);await refresh();return result.user;},[refresh]);
  const register=useCallback(async(fullName:string,phone:string,password:string,role:'buyer'|'vendor')=>{sessionGeneration.current++;setVerificationCode(null);setPasswordReset(null);const result=await api<{token:string;user:User}>('auth/register',{method:'POST',authenticated:false,body:{full_name:fullName,phone,password,role},onVerificationCode:setVerificationCode});await setToken(result.token);setUser(result.user);await refresh();return result.user;},[refresh]);
  const signOut=useCallback(async()=>{setVerificationCode(null);setPasswordReset(null);const generation=++sessionGeneration.current;try{await setToken(null);}finally{if(generation===sessionGeneration.current){setLoading(false);setReady(true);}}if(generation!==sessionGeneration.current)return;setUser(null);setSessionError(null);setNeedsVendorOnboarding(false);setAddresses([]);setPayments([]);setCart([]);setSavedProducts([]);setTeam([]);setLocations([]);setDocuments([]);setPayoutAccountState('');setVendorProducts([]);setBuyerProfile({name:'',phone:'',email:''});setFarmProfile({farm:'',owner:'',bio:''});},[]);

  const refreshAccount=useCallback(async()=>{await loadAccount();},[loadAccount]);
  const value=useMemo<AppStore>(()=>({verificationCode,clearVerificationCode,passwordReset,requestPasswordReset,clearPasswordReset,ready,loading,error,sessionError,needsVendorOnboarding,user,marketProducts,refresh,signIn,register,signOut,
    addresses,addAddress:async(label,details)=>run(async()=>{await api('addresses/save',{method:'POST',body:{label,address_text:details}});await refreshAccount();}),removeAddress:async(id)=>run(async()=>{await api('addresses/delete',{method:'DELETE',body:{id}});await refreshAccount();}),setDefaultAddress:async(id)=>run(async()=>{await api('addresses/default',{method:'POST',body:{id}});await refreshAccount();}),
    payments,addPayment:async()=>run(async()=>{await api('payments/create',{method:'POST',body:{method_type:'cash_on_delivery'}});await refreshAccount();}),removePayment:async(id)=>run(async()=>{await api('payments/delete',{method:'DELETE',body:{id}});await refreshAccount();}),setDefaultPayment:async(id)=>run(async()=>{await api('payments/default',{method:'POST',body:{id}});await refreshAccount();}),
    team,removeTeamMember:async(id)=>run(async()=>{await api('team/remove',{method:'DELETE',body:{id}});await refreshAccount();}),
    locations,addLocation:async(label,details)=>run(async()=>{await api('farm/location/save',{method:'POST',body:{label,address_text:details}});await refreshAccount();}),removeLocation:async(id)=>run(async()=>{await api('farm/location/delete',{method:'DELETE',body:{id}});await refreshAccount();}),setDefaultLocation:async(id)=>run(async()=>{await api('farm/location/default',{method:'POST',body:{id}});await refreshAccount();}),
    documents,removeDocument:async(id)=>run(async()=>{await api('documents/delete',{method:'DELETE',body:{id}});await refreshAccount();}),
    payoutAccount,
    cart,addCartItem:async(name,_unit,_price,quantity)=>run(async()=>{const product=marketProducts.find(item=>item.name===name);if(!product)throw new ApiError('Product is no longer available.',404);await api('cart/add',{method:'POST',body:{product_id:product.id,quantity}});await refreshAccount();}),updateCartQuantity:async(id,quantity)=>run(async()=>{await api('cart/update',{method:'PATCH',body:{cart_item_id:id,quantity}});await refreshAccount();}),removeCartItem:async(id)=>run(async()=>{await api('cart/remove',{method:'DELETE',body:{cart_item_id:id}});await refreshAccount();}),cartNote,setCartNote:async(value)=>run(async()=>{await api('cart/note',{method:'PATCH',body:{note:value}});setCartNoteState(value);}),
    deliveryWindow,setDeliveryWindow,placeOrder:async()=>{const address=addresses.find(item=>item.isDefault);const payment=payments.find(item=>item.isDefault);if(!address||!payment)throw new ApiError('Select an address and payment method first.',422);const order=await api<{order_number:string}>('orders/checkout',{method:'POST',body:{delivery_address_id:address.id,payment_method_id:payment.id}});setLastOrderItems(cart);await run(refreshAccount);return order.order_number;},lastOrderItems,
    marketDistance,marketMethods,setMarketFilters:(distance,methods)=>{setMarketDistance(distance);setMarketMethods(methods);},
    vendorProducts,
    savedProducts,toggleSavedProduct:async(name)=>run(async()=>{const product=marketProducts.find(item=>item.name===name);if(!product)throw new ApiError('Product not found.',404);await api('saved/toggle',{method:'POST',body:{product_id:product.id}});await refreshAccount();}),
    buyerProfile,updateBuyerProfile:async(profile)=>run(async()=>{await api('profile/update',{method:'PATCH',body:{full_name:profile.name,email:profile.email}});await refreshAccount();}),farmProfile,updateFarmProfile:async(profile)=>run(async()=>{await api('farm/update',{method:'PATCH',body:{name:profile.farm,public_description:profile.bio}});await refreshAccount();}),
    notificationSettings,toggleNotification:async(index)=>run(async()=>{const enabled=!notificationSettings[index];await api('preferences/save',{method:'POST',body:{preference_key:preferenceKeys[index],is_enabled:enabled}});setNotificationSettings(current=>current.map((item,itemIndex)=>itemIndex===index?enabled:item));}),
  }),[verificationCode,clearVerificationCode,passwordReset,requestPasswordReset,clearPasswordReset,ready,loading,error,sessionError,needsVendorOnboarding,user,marketProducts,refresh,signIn,register,signOut,addresses,payments,team,locations,documents,payoutAccount,cart,cartNote,deliveryWindow,lastOrderItems,marketDistance,marketMethods,vendorProducts,savedProducts,buyerProfile,farmProfile,notificationSettings,run,refreshAccount]);
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}
export function useAppStore(){const value=useContext(StoreContext);if(!value)throw new Error('AppStoreProvider missing');return value;}
