-- Starter content for the Team Hub. Data only: no tables or columns change here.
-- Every row is inserted only if it isn't there yet, so running this can never
-- overwrite a coach's edit. After the first run, coaches own these texts.
INSERT INTO "page_sections" ("page", "key", "title", "body", "links", "videos", "diagrams", "sort_order", "published", "coach_note") VALUES
  ('guide', 'practice', 'Practice', 'Practices usually run on weekdays from **5:30 to 8:00 PM**.

There is no practice on meet days or when GL is closed. The schedule always has the latest times.', '[{"label": "See the schedule", "url": "/schedule"}]'::jsonb, '[]'::jsonb, '[]'::jsonb, 10, true, ''),
  ('guide', 'meet-day-checklist', 'Meet-day checklist', '- Mask
- Jacket
- Underarm protector
- Knickers
- Long socks
- Glove
- Chest protector, where required
- Two working body cords
- Mask cord and lamé (the metallic vest or jacket) for foil and saber
- Weapons
- Water
- A snack
- Warm clothes', '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, 20, true, ''),
  ('guide', 'registration', 'Registration and clearance', 'Sports registration, physicals and clearance forms go through Governor Livingston High School, never through this site.', '[{"label": "Sports registration", "url": "https://bhpsnj.org/o/glhs/page/sports-registration-and-packet-information-and-directions-3-steps"}]'::jsonb, '[]'::jsonb, '[]'::jsonb, 30, true, ''),
  ('guide', 'state-eligibility', 'State tournament eligibility', '**2026–27 season.** These rules change each year, so check the official pages below.

**To be eligible at all**

A fencer must compete in at least half of the school''s meets through the cutoff, February 6, 2027. If the number of meets is odd, round up.

**Team tournament**

The top 16 teams in each section, North and South, qualify. The ranking uses PowerPoints from a team''s 12 best matches through February 6, 2027.

**Individual championships**

A fencer needs at least 12 regular-season bouts. The top 54 fencers in each weapon, for girls and for boys, qualify by their Touch by Touch ranking. The field can grow to 60 when independent fencers qualify.', '[{"label": "NJSIAA 2026–27 regulations (PDF)", "url": "https://www.njsiaa.org/sites/default/files/documents/2026-11/fencing-regs-2026-27.pdf"}, {"label": "NJSIAA fencing dates", "url": "https://www.njsiaa.org/sports/fencing"}]'::jsonb, '[]'::jsonb, '[]'::jsonb, 40, true, ''),
  ('guide', 'absences', 'Absences and rides', 'Tell the coaches through the team''s usual private channel.

Please don''t put absences, medical details or ride requests in a public form.', '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, 50, true, ''),
  ('guide', 'contacts', 'Contacts', '**Governor Livingston High School**

175 Watchung Blvd, Berkeley Heights, NJ 07922
(908) 464-3100', '[{"label": "GL Athletics", "url": "https://bhpsnj.org/o/glhs/page/athletics"}]'::jsonb, '[]'::jsonb, '[]'::jsonb, 60, true, ''),
  ('guide', 'tryouts', 'Tryouts', '', '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, 70, false, 'Add next season''s dates and what new fencers should expect.'),
  ('guide', 'gear', 'Gear: what to buy and what the team lends', '', '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, 80, false, 'List what the team provides, what families buy, and suggested suppliers.'),
  ('guide', 'ucvts', 'UCVTS students: travel to practice and meets', '', '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, 90, false, 'Add how UCVTS students get to GL, and who to contact.'),
  ('guide', 'bus-and-pickup', 'Bus and pickup rules', '', '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, 100, false, 'Add the school''s rule on riding home with a parent, and the pickup spot.'),
  ('guide', 'expectations', 'Team expectations', '', '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, 110, false, 'Add attendance, conduct and captains'' roles.'),
  ('guide', 'faq', 'Frequently asked questions', '', '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, 120, false, 'Add a question here each time you answer it twice.')
ON CONFLICT ("page", "key") DO NOTHING;
--> statement-breakpoint
INSERT INTO "page_sections" ("page", "key", "title", "body", "links", "videos", "diagrams", "sort_order", "published", "coach_note") VALUES
  ('life', 'support', 'Support GL athletics', 'The Highlander Booster Club supports every GL team.', '[{"label": "Highlander Booster Club", "url": "https://bhpsnj.org/o/glhs/page/highlander-booster-club"}]'::jsonb, '[]'::jsonb, '[]'::jsonb, 10, true, ''),
  ('life', 'potluck', 'Potluck', '', '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, 20, false, 'Add date, place, organizer and sign-up link.'),
  ('life', 'media-day', 'Media Day', '', '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, 30, false, 'Add date, place, organizer and sign-up link.'),
  ('life', 'senior-night', 'Senior Night', '', '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, 40, false, 'Add date, place, organizer and sign-up link.'),
  ('life', 'banquet', 'Banquet', '', '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, 50, false, 'Add date, place, organizer and sign-up link.'),
  ('life', 'fundraising', 'Fundraising', '', '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, 60, false, 'Add date, place, organizer and sign-up link.'),
  ('life', 'spirit-wear', 'Spirit wear', '', '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, 70, false, 'Add date, place, organizer and sign-up link.'),
  ('life', 'volunteering', 'Volunteering', '', '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, 80, false, 'Add date, place, organizer and sign-up link.')
ON CONFLICT ("page", "key") DO NOTHING;
--> statement-breakpoint
INSERT INTO "page_sections" ("page", "key", "title", "body", "links", "videos", "diagrams", "sort_order", "published", "coach_note") VALUES
  ('resources', 'rules-and-brackets', 'Official rules and brackets', '', '[{"label": "NJSIAA fencing: dates and brackets", "url": "https://www.njsiaa.org/sports/fencing"}, {"label": "NJSIAA 2026–27 tournament regulations (PDF)", "url": "https://www.njsiaa.org/sites/default/files/documents/2026-11/fencing-regs-2026-27.pdf"}, {"label": "NJSIAA 2026–27 regular season rules (PDF)", "url": "https://www.njsiaa.org/sites/default/files/documents/2026-11/fencing-regular-season-rules-2026-27.pdf"}, {"label": "NJIFA: home of the Cetrulo and Santelli tournaments", "url": "https://sites.google.com/site/njifa2/home"}, {"label": "USA Fencing: basics of competition", "url": "https://usafencing.org/basics-of-competition"}]'::jsonb, '[]'::jsonb, '[]'::jsonb, 10, true, ''),
  ('resources', 'results-sites', 'Results sites', '', '[{"label": "GL Athletics fencing page", "url": "https://wearegl.digitalsports.com/team/coed-fencing/?level_id=2&season_id=4&ds_menu=schedule"}]'::jsonb, '[]'::jsonb, '[]'::jsonb, 20, true, ''),
  ('resources', 'touch-by-touch', 'Touch by Touch', 'High school fencing results from around the state.', '[{"label": "Touch by Touch: high school results", "url": "https://hs.tbtfencing.com"}]'::jsonb, '[]'::jsonb, '[]'::jsonb, 30, false, 'The site showed a security check when this link was tested, so it was left out. Open it, and publish this section if it works for you.'),
  ('resources', 'drills', 'Drills', '', '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, 40, false, 'Add links once they are approved to share.'),
  ('resources', 'film', 'Film and streams', '', '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, 50, false, 'Add links once they are approved to share.')
ON CONFLICT ("page", "key") DO NOTHING;
--> statement-breakpoint
INSERT INTO "page_sections" ("page", "key", "title", "body", "links", "videos", "diagrams", "sort_order", "published", "coach_note") VALUES
  ('home', 'calendar', 'Add to your calendar', '', '[{"label": "Add to your calendar", "url": "/subscribe"}]'::jsonb, '[]'::jsonb, '[]'::jsonb, 10, true, ''),
  ('home', 'team-guide', 'Team Guide', '', '[{"label": "Team Guide", "url": "/guide"}]'::jsonb, '[]'::jsonb, '[]'::jsonb, 20, true, ''),
  ('home', 'registration', 'Sports registration', '', '[{"label": "Sports registration", "url": "https://bhpsnj.org/o/glhs/page/sports-registration-and-packet-information-and-directions-3-steps"}]'::jsonb, '[]'::jsonb, '[]'::jsonb, 30, true, ''),
  ('home', 'ask', 'Ask a question', '', '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, 40, false, 'Add the address of the form or page where families can ask a question, then publish. It appears on Home once it has a link.')
ON CONFLICT ("page", "key") DO NOTHING;
--> statement-breakpoint
INSERT INTO "page_sections" ("page", "key", "title", "body", "links", "videos", "diagrams", "sort_order", "published", "coach_note") VALUES
  ('learn', 'first-meet', 'Your first meet', '**What you will see**

Two fencers face each other on a long, narrow **strip**. Each one is wired to a scoring box. When a touch lands, the box lights up. A referee stands beside the strip, says what happened and awards the point.

Several bouts may run at once on different strips. A **bout** is one fencer against one opponent.

**How the score works**

A high school meet is a **dual meet**: GL against one other school. There are three weapons, called foil, épée and saber. In each weapon, three GL fencers each fence three opponents. That makes nine bouts per weapon and 27 in all.

The first team to win **14 bouts** wins the meet. The remaining bouts are still fenced, so stay to the end. Girls and boys are scored as separate teams.

**One bout**

A bout is first to five touches, or three minutes of fencing time, whichever comes first. Most are over quickly.

**Where to look**

Watch one fencer, not both. See who is moving forward and who is backing up. Then look at the box, and then at the referee''s hands.

**When to cheer**

Cheer after the referee calls "Halt" and the touch is decided. Keep it down while the fencers are moving, because they need to hear the referee.

**Five words to know**

- **Touch:** a hit that scores a point.
- **Halt:** stop. Fencing stops at once.
- **Parry:** blocking the other fencer''s blade.
- **Riposte:** the answer, an attack made right after a parry.
- **Right of way:** the rule in foil and saber that decides who gets the point when both fencers hit.

You don''t need to follow every call. Even experienced parents ask each other what just happened.', '[]'::jsonb, '[]'::jsonb, '["dual-meet"]'::jsonb, 10, true, ''),
  ('learn', 'three-weapons', 'The three weapons', 'Every fencer on the team trains in a weapon. Each weapon has its own target, its own way to score and its own feel.

**Foil**

- **Target:** the torso only.
- **How you score:** with the tip.
- **Right of way:** yes. This is the rule that gives the touch to the fencer who had the attack when both hit.
- **Watch for:** a white light. It means the tip landed off target. The action stops, and no touch is scored.
- **How it feels:** a quick argument over who is attacking.

**Épée**

- **Target:** the whole body, from mask to shoe.
- **How you score:** with the tip.
- **Right of way:** no. Whoever hits first scores. If both land within 1/25 of a second, both score.
- **Watch for:** hits to the hand and arm, and two lights at once.
- **How it feels:** patient, then sudden.

**Saber**

- **Target:** everything above the waist except the hands. Hits below the waist don''t register or stop the action.
- **How you score:** with the edge or the tip.
- **Right of way:** yes.
- **Watch for:** the first two seconds. In saber, crossing the feet forward is not allowed, so there is no **flèche** (a running attack).
- **How it feels:** fast. Many touches are over before you can say what happened.

The drawings show the target for each weapon. The short films from the FIE, the international fencing federation, show each one at full speed.', '[]'::jsonb, '[{"title": "Foil, explained (FIE)", "id": "g-P_q5gdvRM"}, {"title": "Épée, explained (FIE)", "id": "88mBQ2u2Wb0"}, {"title": "Saber, explained (FIE)", "id": "4ipiJFlU_Dg"}]'::jsonb, '["targets"]'::jsonb, 20, true, ''),
  ('learn', 'who-gets-the-point', 'Who gets the point?', '**Start with the lights**

A colored light means a fencer hit the target. In foil, a white light means the tip landed off target: the action stops, and no touch is scored.

One colored light is easy. That fencer scores. Two colored lights are where it gets interesting.

**When both fencers hit**

In **épée**, there is no more to decide. If both hits land within 1/25 of a second, both fencers score.

In **foil and saber**, only one fencer can score. The referee uses **right of way**: the touch goes to the fencer who had the attack.

**Who has the attack?**

Think of it as a turn. The fencer who starts the attack takes the turn. The other fencer can take it over in two ways:

- with a **parry**, which means blocking the blade. The hit that follows is called a **riposte**.
- when the attack **misses or stops**. Then it is the defender''s turn to go.

So the question is never "who hit first?" It is "whose turn was it?"

**Try it**

Step through the four exchanges in the drawing. Try to make the call before you read the answer.

**At a meet**

The referee says the action in a few words, such as "Attack, parry, riposte, touch left." Listen for the last part. If you hear "attack, no; counterattack," the attack missed and the other fencer took the point.

Two people can see one exchange two ways. The referee''s call is the one that counts.', '[]'::jsonb, '[]'::jsonb, '["right-of-way"]'::jsonb, 30, true, ''),
  ('learn', 'competitions', 'How competitions work', '**Dual meets**

Most of the season is dual meets: GL against one other school. Three GL fencers in each weapon each fence three opponents. That is nine bouts per weapon and 27 in all. The first team to 14 bouts wins, and the remaining bouts are still fenced.

**Cetrulo and Santelli**

These are statewide squad tournaments run by the NJIFA, the state''s fencing association. A **squad** is a school''s fencers in one weapon. Cetrulo is for boys and Santelli is for girls. In 2027 they are on **January 16 (boys) and January 17 (girls)**.

**State team tournament, 2026–27**

The top 16 teams in each section, North and South, qualify. The ranking uses PowerPoints, a score built from a team''s 12 best matches through February 6, 2027.

- **Girls:** rounds on February 9, 11 and 17, sectional final February 22.
- **Boys:** rounds on February 10, 12 and 18, sectional final February 23.
- **State finals, girls and boys:** February 25 at Morris Hills High School.

**State individual championships, 2026–27**

February 27 at Hunterdon Central High School. The top 54 fencers in each weapon, for girls and for boys, qualify by their Touch by Touch ranking. The field can grow to 60 when independent fencers qualify. A fencer needs at least 12 regular-season bouts.

These dates and numbers change each year. The links below are the official source.', '[{"label": "NJSIAA fencing dates", "url": "https://www.njsiaa.org/sports/fencing"}, {"label": "NJSIAA 2026–27 regulations (PDF)", "url": "https://www.njsiaa.org/sites/default/files/documents/2026-11/fencing-regs-2026-27.pdf"}, {"label": "NJIFA", "url": "https://sites.google.com/site/njifa2/home"}]'::jsonb, '[]'::jsonb, '["dual-meet", "state-path"]'::jsonb, 40, true, ''),
  ('learn', 'moving-and-hitting', 'Moving and hitting', '**En garde**

This is the ready position. Knees bent, front foot pointing at the opponent, back foot turned out, weapon up. Everything starts here.

**Footwork**

- **Advance:** a step forward. The front foot moves first, then the back foot.
- **Retreat:** a step back. The back foot moves first.
- **Lunge:** the long reach that finishes most attacks. The arm goes out, the front foot kicks forward and the back leg straightens.
- **Recovery:** getting from the lunge back to en garde, quickly.

**Distance**

Distance is the space between the fencers. Too far, and the attack falls short. Too close, and there is no time to defend. Most good touches come from getting the distance right, not from a fancy blade.

**Basic attacks**

- **Straight attack:** extend and lunge, with nothing extra.
- **Disengage:** pass the tip under the opponent''s blade and hit on the other side.
- **Beat attack:** knock the blade away, then hit.

**Defense**

A **parry** blocks the attack. A **riposte** is the hit that comes straight after it. We call parries by number, because each one closes a different part of the target.

- **Foil and épée:** 4 and 6 are high, 7 and 8 are low.
- **Saber:** 3 and 4 guard the sides, 5 guards the head.

You will hear coaches call these numbers all through practice.', '[]'::jsonb, '[]'::jsonb, '["strip", "parries"]'::jsonb, 50, true, ''),
  ('learn', 'tactics-wheel', 'Tactics: the wheel', 'Every action in fencing has an answer. And every answer has an answer. Put them in order and you get a circle that coaches call the **tactical wheel**.

**Around the wheel**

1. A **simple attack** goes straight to the target.
2. A **parry-riposte** beats it: block the attack, then hit back.
3. A **compound attack** beats the parry. It starts with a **feint**, a fake that draws the parry, then goes around it.
4. A **counterattack** beats the compound attack. The defender hits into it while the attacker is still busy with the fake.
5. **Counter-time** beats the counterattack. The attacker invites it on purpose, parries it and scores.
6. A **feint in time** beats counter-time. It is a fake counterattack that draws the parry, then goes around it.
7. And a **simple attack** beats that, because a fencer who is busy faking can be hit straight away.

**How to use it**

You don''t need to run the whole wheel in a bout. Ask one question after each touch: "What did they just do?" Then pick the next action around.

If your straight attack was parried twice, stop doing it. Show the same start, make it a fake and go around the parry.

**From the stands**

Watch for a fencer who loses two touches the same way and then changes one thing. That is the wheel turning.

Tap an action in the drawing to see what beats it.', '[]'::jsonb, '[]'::jsonb, '["tactics-wheel"]'::jsonb, 60, true, ''),
  ('learn', 'five-touch-strategy', 'Strategy in a five-touch bout', 'Five touches is short. There isn''t time to try everything, so a plan matters.

**First touches: scout**

Use the opening to learn. Does the other fencer attack first or wait? Do they parry or back up? What do they do when they are nervous? A teammate who has already fenced them can tell you.

**Change one thing at a time**

If something works, do it again until it stops working. If it doesn''t, change one thing: the distance, the timing or the target. If you change all three, you won''t know what helped.

**Protect a lead**

At 4–2, the other fencer has to take risks. You don''t. Keep the distance a little longer, make them come to you and be ready to answer.

Time matters too. A bout lasts three minutes of fencing time. The leader when time runs out wins.

**Come back from behind**

There is no four-point touch. Win the next one, then the one after that. Slow down between touches instead of rushing back to the line.

**Reset after every touch**

Good or bad, the last touch is over. Walk back, take one breath and pick one simple idea for the next one.

**Fence for the team**

A dual meet is 27 bouts, and 14 wins it. When the meet is close, every bout counts the same, whether it is the first of the night or the last. Know the team score. Cheer for the next teammate up. Then go fence your own five touches.', '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, 70, true, ''),
  ('learn', 'modern-game', 'How the modern game is played', 'The basics are old. The way top fencers use them keeps changing. Here is what to look for in each weapon today.

**Foil: pressure**

Many foil fencers win by walking forward. They push the opponent down the strip without finishing the attack. The goal is to make the other fencer panic and **counterattack**, which means hitting into an attack instead of defending.

That is what the attacker wants. They are still the one with the attack, so if both hit, the touch is theirs. Or they pull the blade away, let the counterattack miss and then finish.

**Épée: distance**

The whole body is a target, so the closest part is the hand and forearm. Good épée fencers pick at the hand and arm, and only go for the body when the door is open.

A **double**, when both fencers hit and both score, is a tool. A fencer who is ahead can trade doubles all the way to five. A fencer who is behind has to find single lights.

**Saber: two seconds**

Saber is often decided in the first two seconds after the referee starts the action. Both fencers leave the line at once. Each one is deciding whether to go now, go a moment later or make the other one miss.

Two patterns to watch for:

- the **long marching attack:** one fencer has the attack and chases the other down the strip, waiting to finish.
- **making it fall short:** the retreating fencer pulls away just as the attack finishes. The attack misses, and now it is their turn.

**The same idea three times**

In all three weapons, distance comes first. The blade finishes what the feet have already won.', '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, 80, true, ''),
  ('learn', 'rules-and-cards', 'Rules and cards', '**The salute**

Fencers salute each other, the referee and the audience before a bout, by raising the weapon. After the bout they salute again and shake hands. It is how every bout begins and ends.

**Start and halt**

The referee starts each action. When the referee calls **"Halt,"** both fencers stop at once. Nothing that starts after the halt counts.

**Time**

A bout is first to five touches or three minutes of fencing time. The leader at time wins. If the score is tied, there is up to one extra minute. A coin toss beforehand decides who wins if nobody scores in it.

**The cards**

The referee shows a card for a penalty.

- **Yellow** is a warning.
- **Red** gives the opponent a touch.
- **Black** removes the fencer.

A yellow card is common and nothing to worry about. After a yellow, another offense of that kind in the same bout is a red.

**What earns a card**

- **Small offenses** bring the yellow card first, then red. In saber, crossing the feet forward isn''t allowed.
- **Safety and order** offenses are more serious, and can bring a red or a black card.
- **Unsportsmanlike conduct** and tampering with equipment can bring a black card straight away.

**If you disagree with a call**

Leave it to the fencer and the coaches. The best thing to do from the stands is to cheer for the next touch.', '[{"label": "USA Fencing: basics of competition", "url": "https://usafencing.org/basics-of-competition"}]'::jsonb, '[]'::jsonb, '["cards"]'::jsonb, 90, true, ''),
  ('learn', 'glossary', 'Glossary', '**Advance:** A step forward.
**Attack:** The first move to hit, made by extending the arm toward the target.
**Back arm:** The arm that isn''t holding the weapon.
**Beat:** A sharp tap on the opponent''s blade to knock it aside.
**Bell guard:** The round metal guard that protects the hand.
**Black card:** The most serious penalty. The fencer is removed.
**Body cord:** The wire that runs inside the jacket and connects the weapon to the scoring system.
**Bout:** One fencer against one opponent, to five touches or three minutes.
**Cetrulo:** The statewide squad tournament for boys, run by the NJIFA.
**Compound attack:** An attack with one or more fakes before the real hit.
**Counterattack:** Hitting into the opponent''s attack instead of defending.
**Counter-time:** Drawing a counterattack on purpose, then parrying it and scoring.
**Disengage:** Passing the tip under the opponent''s blade to hit on the other side.
**Distance:** The space between the two fencers.
**Double touch:** In épée, both fencers hit within 1/25 of a second and both score.
**Dual meet:** One school against another: 27 bouts, and the first team to 14 wins.
**En garde:** The ready position. Also the referee''s call to get into it.
**Épée:** The weapon with the whole body as target. Tip only, and no right of way.
**Feint:** A fake attack, made to draw a reaction.
**Feint in time:** A fake counterattack, made to draw the parry and go around it.
**Flèche:** A running attack in which the back foot passes the front. Not allowed in saber.
**Foil:** The weapon with the torso as target. Tip only, with right of way.
**Halt:** The referee''s call to stop.
**Knickers:** The white fencing pants that end below the knee.
**Lamé:** The metallic vest or jacket that shows the valid target in foil and saber.
**Lunge:** The long reach forward that finishes an attack.
**Mask cord:** The short wire that connects the mask to the lamé.
**NJIFA:** The New Jersey Interscholastic Fencing Association.
**NJSIAA:** The association that runs New Jersey high school sports and the state tournament.
**Off target:** In foil, a hit outside the torso. A white light shows, the action stops and no touch is scored.
**Parry:** A block with the blade.
**PowerPoints:** The score that ranks teams for the state tournament.
**Preparation:** The moves a fencer makes before the real attack starts.
**Priority:** Another word for right of way. Also what a coin toss decides before the extra minute of a tied bout.
**Recovery:** Getting back to en garde after a lunge.
**Red card:** A penalty that gives the opponent a touch.
**Referee:** The official who starts and stops the action and awards touches.
**Remise:** Hitting again right away after the first attack misses or is parried.
**Retreat:** A step back.
**Right of way:** The rule in foil and saber that gives the touch to the fencer who had the attack when both hit.
**Riposte:** The hit made right after a parry.
**Saber:** The weapon that scores with the edge or the tip, above the waist except the hands. It has right of way.
**Salute:** The greeting with the weapon before and after a bout.
**Santelli:** The statewide squad tournament for girls, run by the NJIFA.
**Squad:** A school''s fencers in one weapon.
**Strip:** The lane the fencers fence on. It is 14 meters long.
**Touch:** A hit that scores a point.
**Underarm protector:** A half-jacket worn under the main jacket for safety.
**Yellow card:** A warning.', '[]'::jsonb, '[]'::jsonb, '["glossary"]'::jsonb, 100, true, ''),
  ('learn', 'watch', 'Watch and learn', 'Four short films. Start with the first one. It explains the whole sport in a few minutes.

After that, watch the film for your fencer''s weapon.

**What to watch for**

- Who is moving forward, and who is moving back?
- Did the first fencer to move also score? Often they didn''t.
- After a double hit, stop the film and make the call yourself. Then listen to the referee.

These are international fencers, so everything is faster than at a high school meet. Slow the film down in the player''s settings if it helps.', '[]'::jsonb, '[{"title": "Fencing, explained (Vox)", "id": "kTw05gC2T9Y"}, {"title": "Foil, explained (FIE)", "id": "g-P_q5gdvRM"}, {"title": "Épée, explained (FIE)", "id": "88mBQ2u2Wb0"}, {"title": "Saber, explained (FIE)", "id": "4ipiJFlU_Dg"}]'::jsonb, '[]'::jsonb, 110, true, '')
ON CONFLICT ("page", "key") DO NOTHING;
--> statement-breakpoint
-- Starter team results. Each is added only where that event exists and has no result yet.
INSERT INTO "event_results" ("logical_id", "team", "gl_score", "opp_score", "saber", "foil", "epee")
SELECT v.id, v.team, v.gl, v.opp, v.saber, v.foil, v.epee
FROM (VALUES
  ('58d40830-8e5a-46df-88eb-91a3edd442b8'::uuid, 'girls', 18, 9, 6, 5, 7),
  ('58d40830-8e5a-46df-88eb-91a3edd442b8'::uuid, 'boys', 21, 6, 9, 6, 6),
  ('11992fce-e4f4-4912-9323-b70f491c2980'::uuid, 'girls', 23, 4, 6, 9, 8),
  ('11992fce-e4f4-4912-9323-b70f491c2980'::uuid, 'boys', 17, 10, 7, 5, 5),
  ('c75dd537-5aab-4563-9758-66f722189aef'::uuid, 'girls', 14, 13, 5, 6, 3),
  ('c75dd537-5aab-4563-9758-66f722189aef'::uuid, 'boys', 19, 8, 5, 7, 7)
) AS v(id, team, gl, opp, saber, foil, epee)
JOIN "logical_events" le ON le."id" = v.id
ON CONFLICT ("logical_id", "team") DO NOTHING;
