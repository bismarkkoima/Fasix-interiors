import { addPhoto } from './photos.js';

const here = f => new URL(`../seed/${f}`, import.meta.url).pathname;

const SERVICES = [
  ['Interior design', 'Homes', 'Full interiors for houses and apartments, planned room by room.', 'We look at how your household moves through the day, then plan each room so it works with the next. You see layouts and materials before anything is ordered.', ['Room layouts', 'Material and colour schemes', 'Furniture selection', 'Lighting plans']],
  ['Interior design', 'Offices', 'Workspaces with room to focus, meet and grow.', 'We plan desks, meeting rooms and shared areas around how your team works, then choose finishes that suit daily use.', ['Desk and meeting room planning', 'Partitions', 'Reception areas', 'Acoustics and lighting']],
  ['Interior design', 'Shops and hospitality', 'Shops, cafes and salons that are easy to move through.', 'Customers should know where to go without being told. We plan the route first, then the counters, displays and lighting along it.', ['Customer flow', 'Counters and displays', 'Branded features', 'Feature lighting']],
  ['Kitchens and joinery', 'Kitchens', 'Cabinets, worktops, appliances and lighting planned together.', 'A good kitchen starts with short walks between the sink, the cooker and the fridge. We measure, plan the layout, then make cabinets to fit.', ['Site measurement', 'Cabinet design', 'Worktops and splashbacks', 'Installation']],
  ['Kitchens and joinery', 'Wardrobes', 'Fitted wardrobes and dressing rooms.', 'We count what you need to store before we draw anything. Rails, shelves and drawers are then sized to match.', ['Fitted wardrobes', 'Walk-in closets', 'Drawers and shelving', 'Mirrors and lighting']],
  ['Kitchens and joinery', 'Custom furniture', 'TV units, shelving, desks and counters made to size.', 'When a shop-bought piece leaves a gap or blocks a door, we make one that fits the wall.', ['TV units', 'Shelving', 'Desks and counters', 'Built-in seating']],
  ['Finishes', 'Ceilings and lighting', 'Gypsum ceilings, hidden light and feature fittings.', 'Ceilings and lighting are planned together, so wiring and fittings are settled before the boards go up.', ['Gypsum ceilings', 'Concealed lighting', 'Pendants and spotlights', 'Feature walls']],
  ['Finishes', 'Floors and walls', 'Flooring, paint, wallpaper and textured finishes.', 'We match each surface to the wear it will take, then to the look you want.', ['Tile, wood and vinyl floors', 'Paint and texture', 'Wallpaper', 'Wall panelling']],
  ['Finishes', 'Curtains and blinds', 'Window treatments made to measure.', 'We balance daylight, privacy and heat for each window, then choose the fabric.', ['Curtains', 'Roller and Roman blinds', 'Sheers', 'Tracks and fitting']],
  ['Design and build', '3D design', 'See the room before the work begins.', 'Realistic images show the layout, colours and furniture together, so changes happen on screen and not on site.', ['3D room images', 'Floor plans', 'Material options', 'Revisions']],
  ['Design and build', 'Renovation', 'One room or a whole property, reworked.', 'We assess what can stay, what must change and the order the work should follow.', ['Site assessment', 'New layouts', 'Trades and materials', 'Final checks']],
];
const FAQS = [
  ['Can I renovate just one room?', 'Yes. We can work on a single room or a whole property.'],
  ['Will I see the design before work begins?', 'Yes. You review layouts and materials first, and 3D images are available.'],
  ['Do you make furniture to size?', 'Yes. Kitchens, wardrobes, TV units and shelving can all be made to fit.'],
  ['What should I have ready when I get in touch?', 'Photos of the space, rough measurements and an idea of when you want to start all help.'],
];
const SAMPLES = [
  ['Garden house', 'Homes', 'house', 'Modern house lit up at dusk behind a large tree'],
  ['White kitchen', 'Kitchens', 'kitchen', 'White kitchen with a stone island and built-in ovens'],
  ['Sunlit lounge', 'Homes', 'living', 'Living room with leather sofa, plants and a wall of framed photos'],
  ['Studio office', 'Offices', 'office', 'Dark blue office with a long glass-lined corridor'],
  ['Charcoal bedroom', 'Homes', 'bedroom', 'Bedroom with charcoal walls, a pale upholstered bed and brass light'],
  ['Timber living room', 'Homes', 'lounge', 'Living room with a grey sofa, leather stools and timber window frames'],
];

export async function seed(db, dir) {
  if (db.get("SELECT 1 FROM settings WHERE key='seeded'")) return;
  const defaults = {
    name: 'Fasix Interiors',
    headline: 'Rooms made for the way you live',
    intro: 'We plan, build and finish interiors for homes, offices and shops.',
    about: 'We design interiors around the people who use them.\n\nEvery project starts with how the space works today and what gets in the way. Layout, materials and lighting follow from that.',
    phone: '', whatsapp: '', email: '', address: '', hours: '', instagram: '', facebook: '', tiktok: '',
  };
  for (const [k, v] of Object.entries(defaults)) db.setSetting(k, v);
  SERVICES.forEach(([grp, title, summary, body, includes], i) =>
    db.run('INSERT INTO services(slug,grp,title,summary,body,includes,position) VALUES(?,?,?,?,?,?,?)', db.slug('services', title), grp, title, summary, body, includes.join('\n'), i + 1));
  FAQS.forEach(([q, a], i) => db.run('INSERT INTO faqs(question,answer,position) VALUES(?,?,?)', q, a, i + 1));
  // Free Unsplash photos, labelled as samples until the owner adds real work.
  for (const [i, [title, category, file, alt]] of SAMPLES.entries()) {
    const id = db.run('INSERT INTO projects(slug,title,category,summary,position,published) VALUES(?,?,?,?,?,1)', db.slug('projects', title), title + ' (sample)', category, 'Sample project with a stock photo', i + 1).lastInsertRowid;
    await addPhoto(db, dir, id, here(file + '.jpg'), alt);
  }
  db.setSetting('seeded', '1');
}
