/** Attachment bytes stay in memory: never fetch a PDF URL or forward it to a service. */
export function attachmentBytes(data:string):Uint8Array{
 const at=data.indexOf(',');
 if(at<0||!/^data:[^,]*;base64$/i.test(data.slice(0,at)))throw new Error('Expected a local attachment');
 const encoded=data.slice(at+1);if(encoded.length>14*1024*1024)throw new RangeError('Attachment is too large');
 const binary=atob(encoded);if(binary.length>10*1024*1024)throw new RangeError('Attachment is too large');
 return Uint8Array.from(binary,char=>char.charCodeAt(0));
}
export function pdfPageGeometry(width:number,height:number,availableWidth:number,availableHeight:number,zoom:string,pixelRatio=1){
 if(![width,height,availableWidth,availableHeight].every(value=>Number.isFinite(value)&&value>0))throw new RangeError('Invalid page dimensions');
 const numeric=Number(zoom),requested=zoom==='fit'?Math.min(availableWidth/width,availableHeight/height):zoom==='width'?availableWidth/width:Number.isFinite(numeric)&&numeric>=.5&&numeric<=3?numeric*4/3:1;
 const scale=Math.min(Math.max(.000001,requested),16384/width,16384/height),w=width*scale,h=height*scale;
 const outputScale=Math.min(Math.max(1,Number.isFinite(pixelRatio)?pixelRatio:1),2,8192/w,8192/h,Math.sqrt(16_000_000/(w*h)));
 return {scale,width:w,height:h,outputScale};
}
