# Makes index.html (the standalone app on GitHub Pages) from app/index.html (the same app inside Claude).
s = open('app/index.html').read()
head = '''<meta name="robots" content="noindex">
<meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="To do">
<link rel="apple-touch-icon" href="apple-touch-icon.png"><link rel="icon" type="image/png" href="favicon.png">
<link rel="manifest" href="manifest.webmanifest">
</head><body>
<script src="standalone.js?v=3"></script>'''
assert s.count('</head><body>') == 1
open('index.html', 'w').write(s.replace('</head><body>', head))
