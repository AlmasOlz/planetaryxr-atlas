export async function vrCapability({secure=globalThis.isSecureContext,xr=globalThis.navigator?.xr}={}){
 if(!secure)return {supported:false,message:'Бұл адрес қауіпсіз контекст емес. VR үшін сенімді HTTPS немесе компьютердегі localhost қажет.'};
 if(!xr?.isSessionSupported)return {supported:false,message:'Бұл браузерде WebXR API қолдауы жоқ. Кәдімгі 3D зерттеуді пайдалана аласың.'};
 try{const supported=await xr.isSessionSupported('immersive-vr');return {supported,message:supported?'VR құрылғысы дайын. Шлемді киіп, «VR режиміне кіру» батырмасын бас.':'immersive-vr сессиясы қолжетімсіз. Үйлесімді шлемді қос немесе 3D зерттеуді пайдалан.'};}
 catch{return {supported:false,message:'VR құрылғысын тексеру мүмкін болмады. Браузер рұқсатын және шлемнің қосылғанын тексер.'};}
}
export function cameraErrorMessage(error){
 const messages={NotAllowedError:'Камераға рұқсат берілмеді. Браузердегі осы сайттың камера рұқсатын өзгертіп, қайта қос.',PermissionDeniedError:'Камераға рұқсат берілмеді. Сайттың камера рұқсатын тексер.',NotFoundError:'Камера табылмады. Камераны қос немесе 3D режимінде зертте.',DevicesNotFoundError:'Құрылғыда камера табылмады. 3D режимін пайдалан.',NotReadableError:'Камера ашылмады. Оны пайдаланып тұрған басқа бағдарламаны жауып, қайта көр.',OverconstrainedError:'Камера қажетті режимді қолдамайды. Басқа камераны не браузерді пайдаланып көр.',SecurityError:'Браузер камераны бұғаттады. Сенімді HTTPS немесе осы компьютердегі localhost арқылы аш.',AbortError:'Камераны қосу тоқтатылды. Қайта қосып көр.'};
 return messages[error?.name]||'Камераны қосу мүмкін болмады. Құрылғыны, браузер рұқсатын және қауіпсіз HTTPS адресін тексер.';
}
