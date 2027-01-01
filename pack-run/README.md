# Pack Boys road race

A 2027 running log for three people. Each runner's miles extend their colored line along a
444-mile driving loop: Holly Springs, Lowland, Wilmington and home. Runner 1 goes
to Lowland first; Runners 2 and 3 go to Wilmington first.

A run slower than 15:00 a mile (`LIMIT` in `index.html`) stays in the log in gray but
does not count.

Everything is in `index.html`, with no build step. Opened as a file, it saves runs
in that browser only. Published as a Claude artifact with the `db` capability, it
shares runs between everyone with access (`runs/<id>`, `runners/<a|b|c>`).

The route and distances were computed from Overture Maps / OpenStreetMap roads
(ODbL); land is from Natural Earth and the state outline from us-atlas. Stops are
placed at town level on purpose: keep street addresses out of this public repo.
