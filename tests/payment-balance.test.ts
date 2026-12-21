import {test} from 'node:test';
import assert from 'node:assert/strict';
import {calculatePaymentBalance} from '../lib/payment-balance';

test('aucun versement laisse le prix complet à payer',()=>assert.deepEqual(calculatePaymentBalance('1200.000',[]),{total:1200,paid:0,remaining:1200,status:'UNPAID'}));
test('un premier versement est affiché comme une avance',()=>assert.deepEqual(calculatePaymentBalance(1200,[{amount:'200.000'}]),{total:1200,paid:200,remaining:1000,status:'ADVANCE'}));
test('plusieurs versements partiels sont cumulés',()=>assert.deepEqual(calculatePaymentBalance(1200,[{amount:200},{amount:300}]),{total:1200,paid:500,remaining:700,status:'PARTIAL'}));
test('le paiement complet ramène le solde à zéro',()=>assert.deepEqual(calculatePaymentBalance(1200,[{amount:500},{amount:700}]),{total:1200,paid:1200,remaining:0,status:'PAID'}));
test('un trop-perçu ne crée pas de solde négatif',()=>assert.equal(calculatePaymentBalance(1200,[{amount:1300}]).remaining,0));
