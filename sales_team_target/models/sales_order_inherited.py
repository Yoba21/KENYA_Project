class SaleOrder(models.Model):
    _inherit = 'sale.order'

    def action_confirm(self):
        """Extends action_confirm to trigger re-computation of daily targets."""
        # Call the original confirmation method first
        res = super(SaleOrder, self).action_confirm()

        # Trigger recomputation for target lines
        for order in self:
            if order.state in ('sale', 'done') and order.user_id and order.date_order:
                # Convert datetime to date properly
                target_date = order.date_order.date()

                # Search for target lines
                target_lines = self.env['sales.person.target.line'].search([
                    ('sales_person_id', '=', order.user_id.id),
                    ('date', '=', target_date),
                ])

                # Invalidate the cache to force recomputation
                if target_lines:
                    target_lines._compute_sale_order_ids()
                    target_lines._compute_daily_achievement()

                    # Manually write the computed values to ensure they're stored
                    for line in target_lines:
                        # This will force the field to recompute and store
                        line.invalidate_recordset(['achieved_amount'])

        return res