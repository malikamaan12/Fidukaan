export const trackedServices=['3d-printing','uv-printing','storefront'];
export const tracksProduction=service=>trackedServices.includes(service);
export const printStages = {
  queued:['Queued','في قائمة الانتظار'],
  printing:['Printing','قيد الطباعة'],
  finishing:['Finishing','قيد التشطيب'],
  ready:['Ready','جاهز للاستلام أو التسليم'],
  complete:['Completed','مكتمل']
};
