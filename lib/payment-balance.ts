export type PaymentEntry={amount:unknown};
export function calculatePaymentBalance(totalAmount:unknown,payments:PaymentEntry[]){
 const total=Math.max(0,Number(String(totalAmount))||0);const paid=payments.reduce((sum,payment)=>sum+(Number(String(payment.amount))||0),0);const remaining=Math.max(0,total-paid);
 const status=paid<=0?'UNPAID':remaining<=0?'PAID':payments.length===1?'ADVANCE':'PARTIAL';
 return {total,paid,remaining,status};
}
