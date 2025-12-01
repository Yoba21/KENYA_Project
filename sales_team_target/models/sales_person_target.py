# In your module's models/sales_target.py file

from odoo import api, fields, models
from datetime import timedelta
from odoo.exceptions import ValidationError


class SalesPersonTarget(models.Model):
    _name = 'sales.person.target'
    _description = 'Salesperson Target Plan'
    _inherit = ['mail.thread']
    _rec_name = 'display_name'
    _order = 'start_date desc'

    # --- Header Information ---
    sales_person_id = fields.Many2one('res.users', string='Salesperson', required=True, tracking=True)
    start_date = fields.Date(string='Start Date', required=True, tracking=True)
    end_date = fields.Date(string='End Date', required=True, tracking=True)

    period_type = fields.Selection(
        [('daily', 'Daily Amount'), ('monthly', 'Period Total (Distributed)')],
        string='Target Type', default='daily', required=True,
        help="Daily: The amount applies to every single day.\nMonthly: The amount is the total for the whole period and will be divided evenly by the number of days."
    )

    target_amount = fields.Monetary(string='Target Amount', currency_field='currency_id', required=True)


    state = fields.Selection([
        ('draft', 'Draft'),
        ('approved', 'Approved'),
    ], string='Status', default='draft', tracking=True)

    # --- Detailed Lines ---
    line_ids = fields.One2many('sales.person.target.line', 'target_id', string="Daily Breakdown")

    # --- Aggregates (Sum of lines) ---
    total_target_amount = fields.Monetary(compute='_compute_totals', string="Total Target Value", store=True)
    total_achieved_amount = fields.Monetary(compute='_compute_totals', string="Total Achieved", store=True)

    currency_id = fields.Many2one('res.currency', default=lambda self: self.env.company.currency_id)
    company_id = fields.Many2one('res.company', default=lambda s: s.env.company)
    display_name = fields.Char(compute='_compute_display_name', store=True)

    @api.constrains('start_date', 'end_date')
    def _check_dates(self):
        for record in self:
            if record.start_date and record.end_date and record.end_date < record.start_date:
                raise ValidationError("End date cannot be before start date.")

    @api.depends('sales_person_id', 'start_date', 'end_date')
    def _compute_display_name(self):
        for rec in self:
            rec.display_name = f"{rec.sales_person_id.name or 'New'} ({rec.start_date} -> {rec.end_date})"

    @api.depends('line_ids.target_amount', 'line_ids.achieved_amount')
    def _compute_totals(self):
        for rec in self:
            rec.total_target_amount = sum(rec.line_ids.mapped('target_amount'))
            rec.total_achieved_amount = sum(rec.line_ids.mapped('achieved_amount'))

    # ---------------------------------------------------------
    # GENERATION LOGIC
    # ---------------------------------------------------------
    def action_approve(self):
        for rec in self:
            if rec.state == 'approved':
                continue

            rec.line_ids.unlink()  # Clear old lines

            days_count = (rec.end_date - rec.start_date).days + 1
            if days_count <= 0:
                continue

            # 1. Prepare Base Amounts (Handles Daily vs. Monthly distribution)
            daily_amt = rec.target_amount
            remainder_amt = 0

            if rec.period_type == 'monthly':
                # Calculate division for monthly/period total
                daily_amt = rec.target_amount / days_count

                # Rounding Fix: Ensure total sum matches the input amount (penny perfect)
                total_calculated_amt = sum(round(daily_amt, 2) for _ in range(days_count))
                remainder_amt = rec.target_amount - total_calculated_amt


            # 2. Loop and Create Lines
            current_date = rec.start_date
            lines = []

            for i in range(days_count):
                is_last_day = (i == days_count - 1)

                this_day_amt = daily_amt

                # Apply remainder fix to the last day if monthly
                if rec.period_type == 'monthly' and is_last_day:
                    this_day_amt += remainder_amt

                lines.append((0, 0, {
                    'date': current_date,
                    'sales_person_id': rec.sales_person_id.id,
                    'target_amount': this_day_amt,
                    'currency_id': rec.currency_id.id,
                }))
                current_date += timedelta(days=1)

            rec.write({
                'line_ids': lines,
                'state': 'approved'
            })

    def action_set_draft(self):
        self.write({'state': 'draft'})


class SalesPersonTargetLine(models.Model):
    _name = 'sales.person.target.line'
    _description = 'Daily Sales Target Detail'
    _order = 'date desc'

    target_id = fields.Many2one('sales.person.target', string="Sales Plan", ondelete='cascade')
    sales_person_id = fields.Many2one('res.users', string='Salesperson', readonly=True)
    date = fields.Date(string='Date', required=True, readonly=True)
    target_amount = fields.Monetary(string='Target Amount', currency_field='currency_id')

    # Add these computed fields for dependencies
    sale_order_ids = fields.One2many(
        'sale.order',
        string="Related Sale Orders",
        compute='_compute_sale_order_ids'
    )

    achieved_amount = fields.Monetary(
        compute='_compute_daily_achievement',
        store=True,
        currency_field='currency_id'
    )

    currency_id = fields.Many2one('res.currency')

    @api.depends('sales_person_id', 'date')
    def _compute_sale_order_ids(self):
        """Compute sale orders for this date and salesperson."""
        for line in self:
            line.sale_order_ids = False
            if not line.sales_person_id or not line.date:
                continue

            start_dt = fields.Datetime.to_datetime(line.date)
            end_dt = start_dt + timedelta(days=1) - timedelta(seconds=1)

            domain = [
                ('user_id', '=', line.sales_person_id.id),
                ('state', 'in', ('sale', 'done')),
                ('date_order', '>=', start_dt),
                ('date_order', '<=', end_dt),
                ('company_id', '=', line.target_id.company_id.id or self.env.company.id),
            ]

            line.sale_order_ids = self.env['sale.order'].search(domain)

    @api.depends('sale_order_ids.state', 'sale_order_ids.amount_total')
    def _compute_daily_achievement(self):
        """Calculates achieved amount based on related sale orders."""
        for line in self:
            line.achieved_amount = sum(line.sale_order_ids.mapped('amount_total'))