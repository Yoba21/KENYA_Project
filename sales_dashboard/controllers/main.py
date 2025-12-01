# -*- coding: utf-8 -*-
import json
from datetime import timedelta
from odoo import http, fields
from odoo.http import request


class DailySalesDashboard(http.Controller):

    @http.route('/daily_sales_dashboard/get_data_owl', type='json', auth='user', methods=['POST'], csrf=False)
    def get_data_owl(self, params=None, **kwargs):
        """Return JSON with KPIs for a given date.
        Expected params: {date: 'YYYY-MM-DD', metric: 'confirmed'|'invoiced'}
        """
        params = params or {}
        metric = params.get('metric', 'confirmed')
        date_str = params.get('date')
        if not date_str:
            date_str = fields.Date.context_today(request.env.user)
        try:
            dt = fields.Date.from_string(date_str)
        except Exception:
            dt = fields.Date.from_string(fields.Date.context_today(request.env.user))
        date_str = fields.Date.to_string(dt)
        next_dt = dt + timedelta(days=1)

        # Domain boundaries for datetime fields: use strings because sale.order.date_order is a datetime
        start = '{} 00:00:00'.format(date_str)
        end = '{} 00:00:00'.format(fields.Date.to_string(next_dt))

        # Count quotations (draft or sent)
        quotations_domain = [
            ('date_order', '>=', start),
            ('date_order', '<', end),
            ('state', 'in', ('draft', 'sent')),
        ]
        quotations_count = request.env['sale.order'].sudo().search_count(quotations_domain)

        # Count confirmed orders (sale or done)
        confirmed_domain = [
            ('date_order', '>=', start),
            ('date_order', '<', end),
            ('state', 'in', ('sale', 'done')),
        ]
        confirmed_count = request.env['sale.order'].sudo().search_count(confirmed_domain)

        total_amount = 0.0
        if metric == 'invoiced':
            # sum posted customer invoices where invoice_date is the selected date
            inv_domain = [
                ('move_type', '=', 'out_invoice'),
                ('state', '=', 'posted'),
                ('invoice_date', '>=', date_str),
                ('invoice_date', '<', fields.Date.to_string(next_dt)),
            ]
            invoices = request.env['account.move'].sudo().search(inv_domain)
            total_amount = sum(inv.amount_total for inv in invoices) if invoices else 0.0
        else:
            # confirmed orders amount_total
            orders = request.env['sale.order'].sudo().search(confirmed_domain)
            total_amount = sum(o.amount_total for o in orders) if orders else 0.0

        return {
            'date': date_str,
            'metric': metric,
            'total_sales_amount': float(total_amount),
            'num_quotations': int(quotations_count),
            'num_confirmed_orders': int(confirmed_count),
        }