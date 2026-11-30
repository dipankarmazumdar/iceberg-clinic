# The Iceberg Clinic

A mobile-first Apache Iceberg performance lab for Dipankar Mazumdar’s AWS re:Invent 2026 session ARC205-S. Open index.html directly or serve this directory with python3 -m http.server. The web app has no build step, backend, or external runtime dependencies. Query metrics and file layouts are illustrative. Progress is saved on the visitor’s device when browser storage is available.

## Publish on GitHub Pages

Push the contents of this directory to the root of the public iceberg-clinic repository. In Settings → Pages, select Deploy from a branch, main, /(root). Open the published HTTPS URL in a signed-out browser. Confirm the three challenges, the AWS catalog listing, and the publication links. The relative asset paths support repository subpaths.

## Booth artwork

After publication, install Pillow and qrcode in a Python environment. Run the following with the verified URL and a local font path. The script fetches the live page anonymously before generating the QR and iPhone wallpaper. It adds booth campaign parameters without collecting analytics. Scan the wallpaper on a physical phone before booth duty.

    python3 tools/booth_assets.py "$PUBLIC_URL" --font "$FONT_FILE"

## Maintain the clinic

Edit index.html for session details, author information, and publisher links. Update the cases and layout function in app.js together when changing any query evidence. Keep the file totals and customer ranges consistent across both views. The delete example demonstrates position deletes on one referenced data file. Use styles.css for colors, typography, and responsive layout.

The resource covers and portrait come from Packt and Cloudera. The Apache Iceberg and Apache Parquet marks come from their respective project sites. The site uses system sans-serif as its default fallback.
