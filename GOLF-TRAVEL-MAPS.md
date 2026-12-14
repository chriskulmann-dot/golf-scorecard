# Golfbag travel maps / Reisekarten

The offline political outlines are **Made with Natural Earth**, whose official [terms of use](https://www.naturalearthdata.com/about/terms-of-use/) release its vector maps into the public domain. Local storage, simplification, modification and redistribution are permitted. No basemap tiles, subscription, API or user coordinates are needed. Golfbag's labels and statistics are separate from the map provider.

Die politischen Grenzen stammen aus **Natural Earth** ([Nutzungsbedingungen](https://www.naturalearthdata.com/about/terms-of-use/), gemeinfrei). Die App speichert vereinfachte Vektoren lokal; keine Kartenkacheln, API, Abos oder Standortdaten nötig. Die Umrisse dienen der Orientierung, nicht der Navigation oder einer amtlichen Grenzbestimmung.

Sources (1:10m; repository snapshot/tag v5.1.2):
- [Natural Earth Admin 0 map units](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-admin-0-details/) · [pinned source](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_admin_0_map_units.geojson).
- [Natural Earth Admin 1 states/provinces](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-admin-1-states-provinces/) · [pinned source](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_admin_1_states_provinces.geojson). Only the 16 German states are retained.

Rebuild with Python 3: save the two pinned sources as world.geojson and admin1.geojson, then run `python build-travel-maps.py world.geojson admin1.geojson > golf-travel-maps.js`. The script requires only Python's standard library. It selects and combines features, crops them to the map extent, simplifies/rounds rings and emits local SVG paths with focus points. Smaller map units have a separate hit marker, and the outline of a small island may be omitted by simplification. The selection list should remain available to choose any region.

**Classification.** Distinct territory codes (such as GP, MQ, GF, AW, CW, SX and MF) remain separate. Scotland, England, Wales and Northern Ireland combine under GB; Antigua and Barbuda combine under AG. NE-prefixed IDs are Natural Earth map units without a usable two-letter country code; representation is not a legal statement of sovereignty. The Europe view follows Natural Earth's geographic group with Cyprus and Türkiye included in the Europe selection; their geographic continent label remains that of the source. This geography does not change the application's existing country statistics or historical records.
