{
    'name': 'Sales Team Targets',
    'version': '18.0.1.0.0',
    'summary': 'Set daily and monthly sales targets per sales team',
    'description': 'Simple module to set daily and monthly sales targets for crm teams and track progress.',
    'author': 'Eyob',
    'category': 'sale',
    'license': 'LGPL-3',
    'depends': ['sale', 'web'],
    'data': [
        'security/sales_team_target_security.xml',
        'security/ir.model.access.csv',
        'views/sales_team_target_views.xml',
        'views/sales_team_target_menu.xml',
    ],
    "assets": {
        "web.assets_backend": [
            "sales_team_target/static/src/js/target_dashboard.js",
        ],
    },
    'installable': True,
    'application': False,
}
