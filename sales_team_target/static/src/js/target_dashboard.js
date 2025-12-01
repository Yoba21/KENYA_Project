/** @odoo-module */

import { Component, useState, onWillStart, onMounted, onWillUnmount, useRef, xml } from "@odoo/owl";
import { registry } from "@web/core/registry";
import { useService } from "@web/core/utils/hooks";
import { loadJS } from "@web/core/assets";

export class TargetDashboard extends Component {
    static template = xml`
        <div class="o_target_dashboard container-fluid p-4" style="height: 100%; overflow-y: auto;">
            <div class="d-flex justify-content-between align-items-center mb-4 flex-wrap gap-2">
                <h3 class="text-primary mb-0">Sales Target vs Achieved</h3>
                
                <div class="d-flex gap-2 align-items-center">
                    <div class="input-group">
                        <span class="input-group-text">From</span>
                        <input type="date" class="form-control" t-model="state.startDate"/>
                    </div>
                    <div class="input-group">
                        <span class="input-group-text">To</span>
                        <input type="date" class="form-control" t-model="state.endDate"/>
                    </div>
                    <button class="btn btn-primary" t-on-click="fetchData">
                        <i class="fa fa-filter"/> Apply
                    </button>
                    <button class="btn btn-secondary" t-on-click="resetFilters">
                        <i class="fa fa-refresh"/> Reset
                    </button>
                </div>
            </div>

            <div t-if="state.loading" class="text-center p-5">
                <div class="spinner-border text-primary" role="status">
                    <span class="visually-hidden">Loading...</span>
                </div>
                <div class="mt-2 text-muted">Loading chart data...</div>
            </div>

            <div t-elif="state.error" class="alert alert-danger" role="alert">
                <i class="fa fa-exclamation-triangle me-2"/>
                <t t-esc="state.error"/>
            </div>

            <div t-elif="!state.data.dates.length" class="alert alert-info" role="alert">
                <i class="fa fa-info-circle me-2"/>
                No sales target data found for the current criteria.
            </div>

            <div t-else="" class="card shadow-sm">
                <div class="card-body">
                    <div style="position: relative; height: 60vh; width: 100%;">
                        <canvas t-ref="chartCanvas"></canvas>
                    </div>
                </div>
            </div>
        </div>
    `;

    setup() {
        this.orm = useService("orm");
        this.notification = useService("notification");
        this.canvasRef = useRef("chartCanvas");
        this.chart = null;

        // Helper function to format date as YYYY-MM-DD
        const formatDate = (date) => date.toISOString().split('T')[0];

        // Calculate default dates (e.g., first and last day of current month)
        const today = new Date();
        const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);
        const lastDay = new Date(today.getFullYear(), today.getMonth() + 1, 0);

        this.state = useState({
            loading: true,
            error: null,
            startDate: formatDate(firstDay),
            endDate: formatDate(lastDay),
            data: {
                dates: [],
                targets: [],
                actuals: []
            }
        });

        // 1. Hook: Before the component starts, load libs and fetch data
        onWillStart(async () => {
            try {
                // Ensure Chart.js is loaded.
                // Note: Odoo often loads Chart.js by default, but this is a safe fallback.
                await loadJS("/web/static/lib/Chart/Chart.js");
            } catch (e) {
                console.warn("Chart.js might already be loaded or failed to load:", e);
            }
            await this.fetchData();
        });

        // 2. Hook: When the DOM is ready, render the chart
        onMounted(() => {
            this.renderChart();
        });

        // 3. Hook: Cleanup when leaving
        onWillUnmount(() => {
            if (this.chart) {
                this.chart.destroy();
            }
        });
    }

    // Helper function to format date as YYYY-MM-DD
    _formatDate(date) {
        return date.toISOString().split('T')[0];
    }

    async resetFilters() {
        const today = new Date();
        this.state.startDate = this._formatDate(new Date(today.getFullYear(), today.getMonth(), 1));
        this.state.endDate = this._formatDate(new Date(today.getFullYear(), today.getMonth() + 1, 0));
        await this.fetchData();
    }

    async fetchData() {
        this.state.loading = true;
        this.state.error = null;

        try {
            const domain = [];

            const start = this.state.startDate;
            const end = this.state.endDate;

            // CRITICAL VALIDATION: Check if start date is after end date
            if (start && end && start > end) {
                this.notification.add("Start date cannot be after end date. Please correct the date range.", { type: 'warning' });
                this.state.loading = false;
                // Clear existing data and re-render to show empty/info state cleanly
                this.state.data = { dates: [], targets: [], actuals: [] };
                this.renderChart();
                return;
            }

            // Build dynamic domain based on date inputs
            if (start) {
                domain.push(['date', '>=', start]);
            }
            if (end) {
                domain.push(['date', '<=', end]);
            }

            // Using the ORM service is the correct way to read data in Odoo 16+
            const result = await this.orm.searchRead(
                "sales.person.target.line",     // Model
                domain,                         // Dynamic Domain
                ["date", "target_amount", "achieved_amount"], // Fields
                {
                    order: "date asc"
                }
            );

            if (result) {
                this.state.data = {
                    dates: result.map(r => r.date),
                    targets: result.map(r => r.target_amount),
                    actuals: result.map(r => r.achieved_amount)
                };
            }
        } catch (error) {
            console.error("Dashboard Error:", error);
            this.state.error = "Could not fetch data. Please check your connection or permissions.";
        } finally {
            this.state.loading = false;
            // If the component is already mounted (re-fetch), re-render the chart
            if (this.canvasRef.el) {
                this.renderChart();
            }
        }
    }

    renderChart() {
        if (!this.canvasRef.el || !this.state.data.dates.length) {
            return;
        }

        const ctx = this.canvasRef.el.getContext("2d");

        if (this.chart) {
            this.chart.destroy();
        }

        // We assume Chart is available globally after loadJS
        if (typeof Chart === 'undefined') {
            this.state.error = "Chart.js library not found.";
            return;
        }

        this.chart = new Chart(ctx, {
            type: 'bar', // Using a bar chart to show both
            data: {
                labels: this.state.data.dates,
                datasets: [
                    {
                        label: 'Target Amount',
                        data: this.state.data.targets,
                        // Changed from 'line' to 'bar'
                        type: 'bar',
                        backgroundColor: 'rgba(255, 99, 132, 0.5)', // Red/Pinkish with transparency
                        borderColor: '#FF6384',
                        borderWidth: 1
                    },
                    {
                        label: 'Achieved Amount',
                        data: this.state.data.actuals,
                        // Bar chart style for Actual
                        type: 'bar',
                        backgroundColor: 'rgba(54, 162, 235, 0.5)', // Blue with transparency
                        borderColor: '#36A2EB',
                        borderWidth: 1
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: {
                    mode: 'index',
                    intersect: false,
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        title: {
                            display: true,
                            text: 'Amount'
                        }
                    },
                    x: {
                        title: {
                            display: true,
                            text: 'Date'
                        }
                    }
                }
            }
        });
    }
}

// Register the component as a client action
registry.category("actions").add("sales_target_dashboard", TargetDashboard);