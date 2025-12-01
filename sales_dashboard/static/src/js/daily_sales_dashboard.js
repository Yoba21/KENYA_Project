odoo.define('daily_sales_dashboard.action', function (require) {
    'use strict';

    const AbstractAction = require('web.AbstractAction');
    const core = require('web.core');
    const rpc = require('web.rpc');
    const { Component, useState, onMounted, mount } = require('owl');

    const qweb = core.qweb;

    // Simple OWL component
    class DailySalesComponent extends Component {
        constructor() {
            super(...arguments);
            const today = new Date();
            const y = today.getFullYear();
            const m = String(today.getMonth() + 1).padStart(2, '0');
            const d = String(today.getDate()).padStart(2, '0');
            this.state = useState({
                date: `${y}-${m}-${d}`,
                metric: 'confirmed',
                total_sales_amount: 0.0,
                num_quotations: 0,
                num_confirmed_orders: 0,
                loading: false,
            });

            onMounted(() => {
                this._fetch();
            });
        }

        async _fetch() {
            this.state.loading = true;
            try {
                const params = {date: this.state.date, metric: this.state.metric};
                const res = await rpc.query({
                    route: '/daily_sales_dashboard/get_data_owl',
                    params: params,
                });
                this.state.total_sales_amount = res.total_sales_amount || 0.0;
                this.state.num_quotations = res.num_quotations || 0;
                this.state.num_confirmed_orders = res.num_confirmed_orders || 0;
            } catch (err) {
                console.error('Error fetching daily sales data', err);
            } finally {
                this.state.loading = false;
            }
        }

        setDate(ev) {
            this.state.date = ev.target.value;
        }

        setMetric(ev) {
            this.state.metric = ev.target.value;
        }

        refresh(ev) {
            ev && ev.preventDefault();
            this._fetch();
        }

        // Render method using QWeb for structure for better Odoo look
        // We'll create HTML via qweb.render and inject into this.el
        // But OWL encourages using templates - for simplicity we return a string here
        // Instead, we'll mount into the container by manipulating DOM using qweb
        // Create a small template inline using qweb
        _renderToDom() {
            const html = qweb.render('DailySales.DashboardContainer');
            return html;
        }
    }

    // Wrapper AbstractAction to mount the OWL component
    const DailySalesAction = AbstractAction.extend({
        contentTemplate: false,
        init: function (parent, action) {
            this._super(parent, action);
        },
        async start() {
            await this._super.apply(this, arguments);
            // Render container from qweb
            this.$el.html(qweb.render('DailySales.DashboardContainer'));
            const mountRoot = document.getElementById('dsd_app_root');
            // Build a small DOM structure for the OWL component to interact with
            mountRoot.innerHTML = `
                <div class="row mb-3">
                    <div class="col-auto">
                        <label for="dsd_date" class="form-label">Select date</label>
                        <input id="dsd_date" type="date" class="form-control" />
                    </div>
                    <div class="col-auto">
                        <label for="dsd_metric" class="form-label">Metric</label>
                        <select id="dsd_metric" class="form-control">
                            <option value="confirmed">Confirmed Orders Amount</option>
                            <option value="invoiced">Invoiced Amount</option>
                        </select>
                    </div>
                    <div class="col-auto d-flex align-items-end">
                        <button id="dsd_refresh" class="btn btn-primary">Refresh</button>
                    </div>
                </div>
                <div class="row" id="dsd_kpis">
                    <div class="col-md-4">
                        <div class="card p-3">
                            <div class="card-body">
                                <h6>Total Sales Amount</h6>
                                <h4 id="dsd_total_amount">0.00</h4>
                            </div>
                        </div>
                    </div>
                    <div class="col-md-4">
                        <div class="card p-3">
                            <div class="card-body">
                                <h6>Quotations Sent</h6>
                                <h4 id="dsd_quotations">0</h4>
                            </div>
                        </div>
                    </div>
                    <div class="col-md-4">
                        <div class="card p-3">
                            <div class="card-body">
                                <h6>Confirmed Orders</h6>
                                <h4 id="dsd_confirmed">0</h4>
                            </div>
                        </div>
                    </div>
                </div>
                <div class="row mt-3">
                    <div class="col-12">
                        <small class="text-muted">Note: "Confirmed Orders Amount" sums <code>sale.order.amount_total</code> for orders in state 'sale' or 'done' on the selected date. "Invoiced Amount" sums posted customer invoices for the selected date.</small>
                    </div>
                </div>
            `;

            // Create instance of OWL component and mount it so it can manage state
            const comp = new DailySalesComponent();
            // Mount the component into the root (it doesn't render UI via template but will handle state and fetching)
            // We will use the component to update DOM elements directly when state changes by watching state
            // Simpler approach: set up DOM bindings here to call component methods

            // Bind inputs to component
            const dateInput = document.getElementById('dsd_date');
            const metricSelect = document.getElementById('dsd_metric');
            const refreshBtn = document.getElementById('dsd_refresh');
            const totalAmountEl = document.getElementById('dsd_total_amount');
            const quotationsEl = document.getElementById('dsd_quotations');
            const confirmedEl = document.getElementById('dsd_confirmed');

            // Initialize inputs with component state
            dateInput.value = comp.state.date;
            metricSelect.value = comp.state.metric;

            // Helper to update UI from component state
            function updateUI(){
                totalAmountEl.textContent = Number(comp.state.total_sales_amount).toFixed(2);
                quotationsEl.textContent = comp.state.num_quotations;
                confirmedEl.textContent = comp.state.num_confirmed_orders;
            }

            // Subscribe to state changes by polling - small and simple
            // (Better: use useEffect inside OWL component to update DOM or implement rendering templates)
            setInterval(updateUI, 500);

            dateInput.addEventListener('change', function(e){ comp.setDate(e); });
            metricSelect.addEventListener('change', function(e){ comp.setMetric(e); });
            refreshBtn.addEventListener('click', function(e){ comp.refresh(e); });

            // Mounting a minimal OWL component instance so lifecycle hooks run
            mount(comp, mountRoot);
        },
    });

    core.action_registry.add('daily_sales_dashboard_action', DailySalesAction);
});
