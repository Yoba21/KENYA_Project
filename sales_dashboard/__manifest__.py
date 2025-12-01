{
    'name': 'Sales Dashboard',
    'version': '18.0.1.0.0',
    'summary': 'Daily sales dashboard - daily KPIs (sales amount, quotations, confirmed orders)',
    'category': 'Sales',
    'author': 'Eyob',
    'license': 'LGPL-3',
    'depends': ['sale', 'account'],
    'data': [
        'views/daily_sales_dashboard_views.xml',
    ],
    'assets': {
        'web.assets_backend': [
            'sales_dashboard/static/src/js/daily_sales_action.js',
        ],
        'web.assets_qweb': [
            'sales_dashboard/static/src/xml/daily_sales_action_templates.xml',
        ],
    },
    'installable': True,
    'application': False,
}
