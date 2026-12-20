/* CSPARTNERS PANEL PRO — the Configurator's field list, shared by the SketchUp Configurator
 * (ui/panel.js) and PanelPro Web (web/app.js): every setting, its label, its kind and when it
 * shows. Add a setting here once and both apps get it; each app draws it its own way.
 *   [key, label, kind, (choices,) condition]   kinds: len deg pct text sel bool mat info btn, '#' = group title
 */
(function () {
  'use strict';
  var YES = function () { return true; };
  var SKIN = function (p) { return !!(p.skin_l || p.skin_r); };
  var DECO = function (p) { return !!(p.skin_l || p.skin_r || p.skin_b || p.add_top); };
  var SKINB = function (p) { return !!(p.skin_l || p.skin_r || p.skin_b); };   // side or back decorative panels
  var FRIDGE = function (p) { return !!p.fridge; };
  var PANEL = function (p) { return !!p.panel; };
  var BED = function (p) { return !!p.bed; };
  var NOTBED = function (p) { return !p.bed && !p.slab; };
  var STOVE = function (p) { return p.appliance === 'stove'; };   // a stove placeholder (nothing cut)
  var SLAB = function (p) { return !!p.slab; };             // a loose stone piece (made by a composition)
  var NOTSTONELESS = function (p) { return !p.bed && !p.panel && !p.slab && !p.in_desk && !p.desk; };
  var DESK = function (p) { return !!p.desk; };
  var PEDOK = function (p) { return !p.in_desk; };   // not on a desk's pedestal (the desk sets it)   // modules that can carry a stone top
  var CROWN = function (p) { return !!p.crown && !p.bed && !p.panel && !p.slab; };
  var STONE = function (p) { return !!p.stone && !p.bed && !p.panel && !p.slab; };

  // ---- what the module actually has (from its layout). A setting tied to one of these shows only
  // when the module has that thing — unless "Show all settings" is on (PPFields.showAll).
  function nookLeaves(n, out) {
    if (!n) { return out; }
    if (n.parts) { n.parts.forEach(function (q) { nookLeaves(q, out); }); } else { out.push(n); }
    return out;
  }
  function rowsOf(p) {
    if (p.layout_mode === 'nooks' && p.nooks) { return nookLeaves(p.nooks, []); }
    var out = [];
    (p.columns || []).forEach(function (c) { if (c.kind !== 'kneehole') { (c.rows || []).forEach(function (r) { out.push(r); }); } });
    return out;
  }
  function frontOf(r) { return String(r.front || '').replace(/^glass_/, ''); }
  function anyRow(p, f) { return rowsOf(p).some(f); }
  var HAS = {
    door: function (p) { return anyRow(p, function (r) { return frontOf(r) === 'door' || frontOf(r) === 'door_pair'; }); },
    sideDoor: function (p) { return anyRow(p, function (r) { return frontOf(r) === 'door_pair' || (frontOf(r) === 'door' && (r.hinge || 'L') !== 'T' && r.hinge !== 'B'); }); },
    lift: function (p) { return anyRow(p, function (r) { return frontOf(r) === 'door' && r.hinge === 'T'; }); },
    flap: function (p) { return anyRow(p, function (r) { return frontOf(r) === 'door' && r.hinge === 'B'; }); },
    drawer: function (p) { return anyRow(p, function (r) { return frontOf(r) === 'drawer' || (r.interior === 'inner_drawers' || r.interior === 'shoe_pullout'); }); },   // runners also for inner drawers / shoe pull-outs
    drawerFace: function (p) { return anyRow(p, function (r) { return frontOf(r) === 'drawer' || frontOf(r) === 'false_front'; }); },
    front: function (p) { return anyRow(p, function (r) { return frontOf(r) !== 'none' && frontOf(r) !== ''; }); },
    shelves: function (p) { return anyRow(p, function (r) { return frontOf(r) !== 'drawer' && r.interior === 'shelves' && (r.shelves || 0) > 0; }); },
    inner: function (p) { return anyRow(p, function (r) { return frontOf(r) !== 'drawer' && ['inner_drawers', 'shoe_pullout', 'shoe_rack'].indexOf(r.interior) >= 0; }); },
    innerDr: function (p) { return anyRow(p, function (r) { return frontOf(r) !== 'drawer' && r.interior === 'inner_drawers'; }); },
    shoePo: function (p) { return anyRow(p, function (r) { return frontOf(r) !== 'drawer' && r.interior === 'shoe_pullout'; }); },
    shoeRack: function (p) { return anyRow(p, function (r) { return frontOf(r) !== 'drawer' && r.interior === 'shoe_rack'; }); },
    split: function (p) {
      if (p.layout_mode === 'nooks') { var n = p.nooks; return !!(n && n.split === 'h' && (n.parts || []).slice(0, -1).some(function (q) { return q.box_split; })); }
      return (p.columns || []).some(function (c) { return (c.rows || []).slice(0, -1).some(function (r) { return r.split; }); });
    },
    hang: function (p) { return anyRow(p, function (r) { return frontOf(r) !== 'drawer' && r.interior === 'hang'; }); },
    knee: function (p) { return p.layout_mode !== 'nooks' && (p.columns || []).some(function (c) { return c.kind === 'kneehole'; }); },
    rows2: function (p) { return p.layout_mode !== 'nooks' && (p.columns || []).some(function (c) { return c.kind !== 'kneehole' && (c.rows || []).length > 1; }); },
    corner: function (p) { return !!p.corner && p.corner !== 'none'; },
    box: function (p) { return !p.panel && !p.bed && !p.slab; }
  };
  var F_ = { showAll: false };
  // ctx(has, extra): shows when the module has it (or Show all), and the extra rule holds
  function ctx(has, extra) {
    return function (p) { return (F_.showAll || has(p)) && (!extra || extra(p)); };
  }
  var DOOR = ctx(HAS.door), DRAWER = ctx(HAS.drawer), FRONT = ctx(HAS.front), CORNER = ctx(HAS.corner);
  var DPULL = DOOR, WPULL = ctx(HAS.drawerFace);
  // a countertop sits on floor-standing modules with fronts (not wall cabinets)
  var ONFLOOR = ctx(function (p) { return HAS.front(p) && !(Number(p.elevation) > 0); });
  var SECTIONS = {
    module: [
      ['name', 'Name', 'text'],
      ['width', 'Width', 'len', NOTBED],
      ['inner_w', 'Inner width (between the sides)', 'len', function (p) { return NOTBED(p) && !p.desk && !STOVE(p); }],
      ['height', 'Height (carcass)', 'len', function (p) { return NOTBED(p) && !p.desk && !p.in_desk; }],
      ['height', 'Height (floor to the top of the desktop)', 'len', DESK],
      ['depth', 'Depth (box, without fronts)', 'len', function (p) { return NOTBED(p) && !p.desk && !p.in_desk; }],
      ['depth', 'Depth (desktop)', 'len', DESK],
      ['elevation', 'Insert height above pick point', 'len', function (p) { return NOTBED(p) && !p.in_desk; }],
      // ---- beds: the size comes from the mattress; the height is floor → top of the mattress
      ['#', 'Bed', BED],
      ['bed_style', 'Style', 'cards', [
        ['simple', 'Simple frame', 'Skirts between L legs at the corners', 'M3 8h34v12H3z|M0 16h40v12H0zM0 28h5v17H0zM35 28h5v17h-5z'],
        ['floating', 'Floating frame', 'On a base set back on 3 sides, no legs', 'M3 14h34v12H3z|M0 22h40v12H0zM7 34h26v11H7z'],
        ['japanese', 'Japanese style', 'Low, wide ledge on 3 sides', 'M8 22h24v12H8z|M0 31h40v6H0zM8 37h24v8H8z']], BED],
      ['bed_size', 'Mattress size', 'sel', [['twin', 'Twin — 965 × 1905 mm (38 × 75 in)'], ['full', 'Full — 1372 × 1905 mm (54 × 75 in)'], ['queen', 'Queen — 1524 × 2032 mm (60 × 80 in)'], ['king', 'King — 1930 × 2032 mm (76 × 80 in)'], ['custom', 'Custom size']], BED],
      ['bed_mw', 'Mattress width', 'len', function (p) { return p.bed && p.bed_size === 'custom'; }],
      ['bed_ml', 'Mattress length', 'len', function (p) { return p.bed && p.bed_size === 'custom'; }],
      ['bed_height', 'Overall height (floor to top of mattress)', 'len', BED],
      ['bed_clear', 'Floor clearance', 'len', function (p) { return p.bed && p.bed_style !== 'japanese'; }],
      ['bed_info', '', 'info', BED],
      ['bed_leg_w', 'Leg width (each side of the L)', 'len', function (p) { return p.bed && p.bed_style === 'simple'; }],
      ['bed_setback', 'Base set-back (sides and foot)', 'len', function (p) { return p.bed && p.bed_style === 'floating'; }],
      ['bed_jp_build', 'Construction', 'sel', [['18', '18 mm — inner bands, ledge supports, notched corner'], ['38', '38 mm — single rails and ledge']], function (p) { return p.bed && p.bed_style === 'japanese'; }],
      ['bed_heavy_t', 'Rail, ledge and centre beam thickness', 'len', function (p) { return p.bed && p.bed_style === 'japanese' && p.bed_jp_build === '38'; }],
      ['bed_ledge_w', 'Ledge width (from the inner band’s inner face)', 'len', function (p) { return p.bed && p.bed_style === 'japanese'; }],
      ['#', 'Mattress', BED],
      ['bed_mattress', 'Show the mattress (picture only, not cut)', 'bool', BED],
      ['bed_mt', 'Mattress thickness', 'len', BED],
      ['bed_inset', 'Inner frame below the top edge (mattress sits this − the deck)', 'len', BED],
      ['bed_gap', 'Gap around the mattress', 'len', BED],
      ['bed_support', 'Mattress support', 'sel', [['slats', 'Slats, cut (inner frame material and thickness)'], ['solid', 'Solid sheet'], ['roll', 'Store-bought slat roll (not cut)']], BED],
      ['bed_slat_w', 'Slat width', 'len', function (p) { return p.bed && p.bed_support === 'slats'; }],
      ['bed_slat_gap', 'Largest gap between slats', 'len', function (p) { return p.bed && p.bed_support === 'slats'; }],
      ['bed_roll_t', 'Slat thickness', 'len', function (p) { return p.bed && p.bed_support === 'roll'; }],
      ['bed_roll_w', 'Slat width', 'len', function (p) { return p.bed && p.bed_support === 'roll'; }],
      ['bed_roll_rise', 'Arch (rise in the middle)', 'len', function (p) { return p.bed && p.bed_support === 'roll'; }],
      ['bed_roll_gap', 'Gap between slats', 'len', function (p) { return p.bed && p.bed_support === 'roll'; }],
      ['#', 'Headboard', BED],
      ['bed_hb', 'Headboard (screwed to the head band)', 'bool', BED],
      ['bed_hb_h', 'Headboard height above the mattress', 'len', function (p) { return p.bed && p.bed_hb; }],
      ['bed_hb_w', 'Headboard width (0 = as wide as the bed)', 'len', function (p) { return p.bed && p.bed_hb; }],
      ['bed_hb_t', 'Headboard thickness', 'len', function (p) { return p.bed && p.bed_hb; }],
      ['#', 'Corner module', CORNER],
      ['corner', 'Blind corner', 'sel', [['none', 'No (regular module)'], ['left', 'Blind on the left'], ['right', 'Blind on the right']], CORNER],
      ['corner_info', '', 'info', ctx(HAS.corner, function (p) { return p.corner && p.corner !== 'none'; })],
      ['corner_size', 'Blind side width', 'sel', [['auto', 'From the other module (depth + front + clearance)'], ['blind', 'Blind panel width'], ['door', 'Door width (blind side takes the rest)']], ctx(HAS.corner, function (p) { return p.corner && p.corner !== 'none'; })],
      ['corner_blind_w', 'Blind panel width', 'len', ctx(HAS.corner, function (p) { return p.corner && p.corner !== 'none' && p.corner_size === 'blind'; })],
      ['corner_door_w', 'Door width', 'len', ctx(HAS.corner, function (p) { return p.corner && p.corner !== 'none' && p.corner_size === 'door'; })],
      ['corner_nb_depth', 'Depth of the module on the other wall', 'len', ctx(HAS.corner, function (p) { return p.corner && p.corner !== 'none'; })],
      ['corner_clear', 'Clearance strip (holds the other module away)', 'len', ctx(HAS.corner, function (p) { return p.corner && p.corner !== 'none'; })],
      ['corner_div_w', 'Hinge divider depth', 'len', ctx(HAS.corner, function (p) { return p.corner && p.corner !== 'none'; })],
      ['#', 'Stove', STOVE],
      ['stove_burners', 'Burners', 'sel', [['4', '4'], ['5', '5'], ['6', '6']], STOVE],
      ['#', 'Fridge size', FRIDGE],
      ['fridge_w', 'Fridge width', 'len', FRIDGE],
      ['fridge_h', 'Fridge height', 'len', FRIDGE],
      ['fridge_d', 'Fridge depth', 'len', FRIDGE],
      ['fridge_gap_side', 'Gap at each side of the fridge', 'len', FRIDGE],
      ['fridge_gap_top', 'Gap above the fridge', 'len', FRIDGE],
      ['fridge_auto', 'Size the module from the fridge', 'bool', FRIDGE],
      ['fridge_fit', 'Fit module to fridge', 'btn', function (p) { return !!p.fridge && !p.fridge_auto; }],
      ['fridge_style', 'Fridge shown in 3D', 'sel', [['french', 'French doors (two doors over a freezer drawer)'], ['side', 'Double door, side by side'], ['over_under', 'Over and under (freezer on top)'], ['single', 'Single door'], ['none', 'Do not show the fridge']], FRIDGE],
      ['#', 'Fridge enclosure', FRIDGE],
      ['fridge_info', '', 'info', FRIDGE],
      ['fridge_back', 'Back behind the fridge', 'sel', [['full', 'Full back (floor to top)'], ['none', 'None (only the top cabinet back)']], FRIDGE],
      ['fridge_top_h', 'Top cabinet height', 'len', FRIDGE],
      ['fridge_top_full', 'Top cabinet full depth (same as the sides)', 'bool', FRIDGE],
      ['fridge_top_d', 'Top cabinet depth (front flush with the sides)', 'len', function (p) { return !!p.fridge && !p.fridge_top_full; }],
      ['#', 'Stone piece', SLAB],
      ['slab_info', '', 'info', SLAB],
      ['slab_kind', 'Piece', 'sel', [['top', 'Top slab'], ['splash', 'Backsplash'], ['trim', 'Trim']], SLAB],
      ['slab_l', 'Length', 'len', SLAB],
      ['slab_w', 'Depth (top) or height (backsplash / trim)', 'len', SLAB],
      ['stone_t', 'Slab', 'sel', [['20', 'Single 2 cm slab'], ['40', '4 cm (doubled, double bullnose)']], function (p) { return p.slab && p.slab_kind === 'top'; }],
      ['stone_look', 'Stone', 'sel', [['marble_white', 'White marble'], ['granite_grey', 'Grey granite'], ['granite_black', 'Black granite'], ['marble_black', 'Black marble']], SLAB],
      ['#', 'Panel', PANEL],
      ['panel_kind', 'Kind of panel', 'sel', [['top', 'Top / overpanel (lies flat over modules)'], ['bottom', 'Underpanel (lies flat under wall cabinets)'], ['side', 'End panel (stands at the side)'], ['filler', 'Filler (closes a gap at the front)'], ['crown', 'Crown (strip on edge on top, up to the ceiling)'], ['back', 'Back cover']], PANEL],
      ['panel_info', '', 'info', PANEL],
      ['panel_t_same', 'Same as panel thickness', 'bool', PANEL],
      ['panel_t', 'Thickness', 'len', function (p) { return p.panel && !p.panel_t_same; }],
      ['panel_eb', 'Edge banding', 'sel', [['front', 'One long edge (the one in view)'], ['long', 'Both long edges'], ['all', 'All four edges'], ['none', 'None']], PANEL]
    ],
    box: [
      ['#', 'Construction'],
      ['construction', 'Construction type', 'sel', [['frameless', 'Frameless (European)'], ['face_frame', 'Face frame']]],
      ['joint', 'Carcass joint', 'cards', [
        ['sides_full', 'Sides full height', 'Top and bottom between the sides (standard)', 'M0 0h6v44H0zM34 0h6v44h-6z|M6 0h28v6H6zM6 38h28v6H6z'],
        ['top_full', 'Top full width', 'Top over the sides · bottom between the sides', 'M0 6h6v38H0zM34 6h6v38h-6z|M0 0h40v6H0zM6 38h28v6H6z'],
        ['bottom_full', 'Bottom full width', 'Bottom under the sides · top between the sides', 'M0 0h6v38H0zM34 0h6v38h-6z|M6 0h28v6H6zM0 38h40v6H0z'],
        ['top_bottom_full', 'Top and bottom full width', 'Both over the sides', 'M0 6h6v32H0zM34 6h6v32h-6z|M0 0h40v6H0zM0 38h40v6H0z']]],
      ['side_up', 'Sides go up past the top', 'len', function (p) { return p.joint === 'sides_full'; }],
      ['side_down', 'Sides go down past the bottom', 'len', function (p) { return p.joint === 'sides_full' && p.kick_type === 'none'; }],
      ['top_setback', 'Top set back from the front (fronts become inset)', 'len', function (p) { return p.joint === 'sides_full' && p.top_type !== 'stretchers'; }],
      ['t', 'Panel thickness', 'len'],
      ['#', 'Back'],
      ['back_mount', 'Back panel|back', 'cards', [
        ['inset', 'Inside (set in)', 'Set in between the sides', 'M0 0h6v40H0zM34 0h6v40h-6z|M6 30h28v5H6z'],
        ['applied', 'Outside (applied)', 'Applied to the rear', 'M0 0h6v40H0zM34 0h6v40h-6z|M0 40h40v5H0z']]],
      ['back_slot', 'Slotted into grooves', 'bool', function (p) { return p.back_mount === 'inset'; }],
      ['back_floor', 'Back: down to the floor', 'bool', function (p) { return p.back_mount === 'applied'; }],
      ['back_hset', 'Back: height of its own', 'bool', function (p) { return p.back_mount === 'applied'; }],
      ['back_h', 'Back height', 'len', function (p) { return p.back_mount === 'applied' && p.back_hset; }],
      ['back_over', 'Back: may go past the module height', 'bool', function (p) { return p.back_mount === 'applied' && p.back_hset; }],
      ['back_t_same', 'Same thickness as carcass panels', 'bool'],
      ['back_t', 'Back thickness', 'len', function (p) { return !p.back_t_same; }],
      ['back_recess', 'Back recess from rear edge', 'len', function (p) { return p.back_mount === 'inset'; }],
      ['groove_depth', 'Groove depth', 'len', function (p) { return p.back_mount === 'inset' && p.back_slot; }],
      ['back_groove_w', 'Groove width (thicker backs get a rebated tongue)', 'len', function (p) { return p.back_mount === 'inset' && p.back_slot; }],
      ['#', 'Top'],
      ['top_type', 'Carcass top', 'sel', [['stretchers', 'Stretchers (rails)'], ['full_panel', 'Full panel']]],
      ['front_stretcher_orient', 'Front stretcher', 'sel', [['flat', 'Flat'], ['on_edge', 'On edge (vertical)']], function (p) { return p.top_type === 'stretchers'; }],
      ['stretcher_w', 'Front stretcher width', 'len', function (p) { return p.top_type === 'stretchers'; }],
      ['stretcher_drop', 'Front stretcher drop from top', 'len', function (p) { return p.top_type === 'stretchers'; }],
      ['stretcher_setback', 'Front stretcher setback', 'len', function (p) { return p.top_type === 'stretchers'; }],
      ['rear_stretcher', 'Rear stretcher', 'bool', function (p) { return p.top_type === 'stretchers'; }],
      ['rear_stretcher_orient', 'Rear stretcher orientation', 'sel', [['flat', 'Flat'], ['on_edge', 'On edge (vertical)']], function (p) { return p.top_type === 'stretchers' && p.rear_stretcher; }],
      ['rear_stretcher_w', 'Rear stretcher width', 'len', function (p) { return p.top_type === 'stretchers' && p.rear_stretcher; }],
      ['#', 'Base / toe kick'],
      ['kick_type', 'Base type', 'sel', [['legs', 'Adjustable legs (toe kick bought, not cut)'], ['integral', 'Notched sides (integral kick)'], ['plinth', 'Toe kick frame'], ['frame', 'Separate plinth frame'], ['none', 'None (sits on floor / wall-hung)']]],
      ['kick_h', 'Toe kick height', 'len', function (p) { return p.kick_type !== 'none'; }],
      ['kick_setback', 'Toe kick setback (0 = flush plinth)', 'len', function (p) { return p.kick_type !== 'none' && p.kick_type !== 'frame'; }],
      ['kick_setback', 'Front recess', 'len', function (p) { return p.kick_type === 'frame'; }],
      ['kick_side_rec', 'Side recess (each side)', 'len', function (p) { return p.kick_type === 'frame'; }],
      ['kick_back_rec', 'Back recess', 'len', function (p) { return p.kick_type === 'frame'; }],
      ['#', 'Decorative panels'],
      ['deco_info', '', 'info', DECO],
      ['skin_r', 'Right|deco', 'bool'],
      ['skin_l', 'Left|deco', 'bool'],
      ['add_top', 'Top|deco', 'bool', PEDOK],
      ['skin_b', 'Back|deco', 'bool'],
      ['skin_t_same', 'Same as panel thickness', 'bool', SKINB],
      ['skin_t', 'Side panel thickness', 'len', function (p) { return SKINB(p) && !p.skin_t_same; }],
      ['skin_add', 'Add side panels to the module width', 'bool', SKIN],
      ['skin_front_flush', 'Front: flush with the fronts', 'bool', SKIN],
      ['skin_front', 'Front projection', 'len', function (p) { return SKIN(p) && !p.skin_front_flush; }],
      ['skin_back', 'Back projection', 'len', SKIN],
      ['skin_top', 'Top projection', 'len', function (p) { return SKINB(p) && !(p.add_top && p.top_skin_mode === 'over') && !(p.add_top && p.skin_top_flush); }],
      ['skin_top_flush', 'Side panels: flush with the top panel', 'bool', function (p) { return SKIN(p) && p.add_top && p.top_skin_mode === 'between'; }],
      ['skin_floor', 'Bottom: to the floor', 'bool', SKINB],
      ['skin_bottom', 'Bottom projection', 'len', function (p) { return SKINB(p) && !p.skin_floor; }],
      ['top_t_same', 'Same as panel thickness', 'bool', function (p) { return p.add_top; }],
      ['top_t', 'Top panel thickness', 'len', function (p) { return p.add_top && !p.top_t_same; }],
      ['top_skin_mode', 'Top panel', 'sel', [['over', 'Over the side panels'], ['between', 'Between the side panels']], function (p) { return SKIN(p) && p.add_top; }],
      ['top_oh_front', 'Top panel overhang — front', 'len', function (p) { return p.add_top; }],
      ['top_oh_sides', 'Top panel overhang — each side', 'len', function (p) { return p.add_top; }],
      ['top_oh_back', 'Top panel overhang — back', 'len', function (p) { return p.add_top; }],
      ['#', 'Crown', NOTSTONELESS],
      ['crown', 'Crown (strips on edge on top of the module)', 'bool', NOTSTONELESS],
      ['crown_sides', 'Crown sides', 'sel', [['F', 'Front'], ['FL', 'Front + left'], ['FR', 'Front + right'], ['FLR', 'Front + both sides'], ['FLRB', 'All four sides'],
        ['L', 'Left'], ['R', 'Right'], ['LR', 'Both sides'], ['B', 'Back'], ['FB', 'Front + back'], ['LB', 'Left + back'], ['RB', 'Right + back'], ['LRB', 'Both sides + back'],
        ['FLB', 'Front + left + back'], ['FRB', 'Front + right + back']], CROWN],
      ['crown_pos', 'Crown position', 'sel', [['fronts', 'In line with the fronts'], ['carcass', 'In line with the carcass edge'], ['recessed', 'Recessed']], CROWN],
      ['crown_setback', 'Recessed by', 'len', function (p) { return CROWN(p) && p.crown_pos === 'recessed'; }],
      ['crown_h', 'Crown height', 'len', CROWN],
      ['crown_t_same', 'Same as panel thickness', 'bool', CROWN],
      ['crown_t', 'Crown thickness', 'len', function (p) { return CROWN(p) && !p.crown_t_same; }],
      ['#', 'Stone top', NOTSTONELESS],
      ['stone', 'Show a granite / marble top (picture only, not cut)', 'bool', NOTSTONELESS],
      ['stone_t', 'Slab', 'sel', [['20', 'Single 2 cm slab'], ['40', '4 cm (doubled, double bullnose)']], STONE],
      ['stone_look', 'Stone', 'sel', [['marble_white', 'White marble'], ['granite_grey', 'Grey granite'], ['granite_black', 'Black granite'], ['marble_black', 'Black marble']], STONE],
      ['stone_ref', 'Front overhang measured from', 'sel', [['fronts', 'The fronts (doors / drawers)'], ['carcass', 'The carcass']], STONE],
      ['stone_oh_front', 'Stone overhang — front', 'len', STONE],
      ['stone_oh_left', 'Stone overhang — left', 'len', STONE],
      ['stone_oh_right', 'Stone overhang — right', 'len', STONE],
      ['stone_oh_back', 'Stone overhang — back', 'len', STONE]
    ],
    base: [],
    // a desk: the desktop, the client-side back panel and what stands on each side
    desk: [
      ['#', 'Desktop'],
      ['desk_top', 'Desktop', 'sel', [['single', 'One board'], ['double_full', 'Double: two full boards'], ['double_strips', 'Double: one board + strips under the edges']]],
      ['desk_t', 'Board thickness', 'len'],
      ['desk_strip_w', 'Strip width', 'len', function (p) { return p.desk_top === 'double_strips'; }],
      ['desk_oh_front', 'Overhang — user side', 'len'],
      ['desk_oh_back', 'Overhang — client side', 'len'],
      ['desk_oh_left', 'Overhang — left', 'len', function (p) { return p.desk_l_kind !== 'cascade'; }],
      ['desk_oh_right', 'Overhang — right', 'len', function (p) { return p.desk_r_kind !== 'cascade'; }],
      ['#', 'Back panel (client side)'],
      ['desk_back', 'Back panel (client side)', 'bool'],
      ['desk_back_mode', 'Back panel', 'sel', [['full', 'Full width, behind the pedestals'], ['between', 'Between the pedestals']], function (p) { return p.desk_back; }],
      ['desk_back_grain', 'Grain', 'sel', [['h', 'Horizontal (along the desk)'], ['v', 'Vertical (up and down)']], function (p) { return p.desk_back; }],
      ['desk_back_floor', 'Down to the floor', 'bool', function (p) { return p.desk_back; }],
      ['desk_back_h', 'Height under the desktop', 'len', function (p) { return p.desk_back && !p.desk_back_floor; }],
      ['desk_back_inset', 'Set in from the back', 'len', function (p) { return p.desk_back && p.desk_back_mode === 'between'; }],
      ['#', 'Left side|desk'],
      ['desk_l_kind', 'Left side|desk', 'sel', [['pedestal', 'Pedestal'], ['cascade', 'Cascade leg'], ['none', 'Nothing (wall or bracket)']]],
      ['desk_l_pos', 'Position', 'sel', [['end', 'At the end'], ['left', 'Distance from the left edge'], ['right', 'Distance from the right edge'], ['center', 'Centred']], function (p) { return p.desk_l_kind === 'pedestal'; }],
      ['desk_l_x', 'Distance', 'len', function (p) { return p.desk_l_kind === 'pedestal' && (p.desk_l_pos === 'left' || p.desk_l_pos === 'right'); }],
      ['#', 'Right side|desk'],
      ['desk_r_kind', 'Right side|desk', 'sel', [['pedestal', 'Pedestal'], ['cascade', 'Cascade leg'], ['none', 'Nothing (wall or bracket)']]],
      ['desk_r_pos', 'Position', 'sel', [['end', 'At the end'], ['left', 'Distance from the left edge'], ['right', 'Distance from the right edge'], ['center', 'Centred']], function (p) { return p.desk_r_kind === 'pedestal'; }],
      ['desk_r_x', 'Distance', 'len', function (p) { return p.desk_r_kind === 'pedestal' && (p.desk_r_pos === 'left' || p.desk_r_pos === 'right'); }],
      ['#', 'Materials'],
      ['mat_top', 'Desktop, back panel and legs', 'mat']
    ],
    layout: [
      ['#', 'From your layout'],
      ['row_divider', 'Between rows', 'sel', [['none', 'Nothing (fronts only)'], ['fixed_shelf', 'Fixed shelf']], ctx(HAS.rows2)],
      ['shelf_setback', 'Adjustable shelf setback', 'len', ctx(HAS.shelves)],
      ['#', 'Behind the doors', ctx(HAS.inner)],
      ['inner_pull', 'Inner drawer pull', 'sel', [['finger', 'Finger cut-out'], ['low', 'Lower front (the gap is the pull)'], ['none', 'None']], ctx(HAS.innerDr)],
      ['shoe_lip_h', 'Shoe pull-out lip height', 'len', ctx(HAS.shoePo)],
      ['shoe_incline', 'Shoe rack incline', 'deg', ctx(HAS.shoeRack)],
      ['split_top', 'Top of the lower boxes (split module)', 'sel', [['stretchers', 'Stretchers'], ['full_panel', 'Full panel']], ctx(HAS.split)],
      ['rod_drop', 'Hanging rail below top', 'len', ctx(HAS.hang)],
      ['hangers', 'Clothes hangers (look only)', 'sel', [['normal', 'Normal'], ['half', 'A few'], ['full', 'Full rail'], ['off', 'None']], ctx(HAS.hang)],
      ['modesty_h', 'Kneehole modesty panel height', 'len', ctx(HAS.knee)],
      ['knee_sides', 'Kneehole sides to the floor', 'sel', [['end', 'End panel only'], ['all', 'End panel and pedestal sides']], ctx(HAS.knee)]
    ],
    fronts: [
      ['#', 'Fronts', FRONT],
      ['overlay', 'Door mounting', 'sel', [['full', 'Full overlay'], ['half', 'Half overlay'], ['inset', 'Inset']], FRONT],
      ['front_t_same', 'Same as panel thickness', 'bool', FRONT],
      ['front_t', 'Front thickness', 'len', ctx(HAS.front, function (p) { return !p.front_t_same; })],
      ['gap', 'Gap between fronts', 'len', FRONT],
      ['reveal', 'Outer reveal (full overlay)', 'len', ctx(HAS.front, function (p) { return p.construction === 'frameless' && p.overlay === 'full'; })],
      ['#', 'Style', FRONT],
      ['front_style', 'Front style', 'sel', [['slab', 'Flat slab'], ['shaker', 'Shaker (5-piece)'], ['plank', 'Planks (separate boards)'], ['grooved', 'Plank look (V-grooved slab)'], ['glass', 'Glass (black aluminium frame) — doors only']], FRONT],
      ['plank_w', 'Plank width (target)', 'len', ctx(HAS.front, function (p) { return p.front_style === 'plank' || p.front_style === 'grooved'; })],
      ['plank_gap', 'Gap between planks', 'len', ctx(HAS.front, function (p) { return p.front_style === 'plank'; })],
      ['plank_dir', 'Plank direction', 'sel', [['vertical', 'Vertical'], ['horizontal', 'Horizontal']], ctx(HAS.front, function (p) { return p.front_style === 'plank' || p.front_style === 'grooved'; })],
      ['shaker_w', 'Shaker stile/rail width', 'len', ctx(HAS.front, function (p) { return p.front_style === 'shaker'; })],
      ['shaker_panel_t', 'Shaker panel thickness', 'len', ctx(HAS.front, function (p) { return p.front_style === 'shaker'; })]
    ],
    pulls: [
      ['#', 'Pulls', FRONT],
      ['pull_finish', 'Pull finish', 'sel', [['black', 'Black'], ['stainless', 'Stainless steel'], ['aluminium', 'Aluminium'], ['gold', 'Gold / brass']], function (p) { return (DPULL(p) && p.door_pull !== 'none') || (WPULL(p) && p.drawer_pull !== 'none'); }],
      ['door_pull', 'Door pull', 'sel', [['none', 'None'], ['tbar', 'T-bar on the face'], ['wedge', 'Wedge on an edge'], ['profile', 'Full-length profile on an edge']], DOOR],
      ['door_pull_corner', 'Door: corner (A–D, from the hinge)', 'sel', [['A', 'A — top, hinge side'], ['B', 'B — top, opening side'], ['C', 'C — bottom, hinge side'], ['D', 'D — bottom, opening side']], function (p) { return DPULL(p) && (p.door_pull !== 'none'); }],
      ['door_pull_edge', 'Door: edge at that corner', 'sel', [['h', 'Top / bottom edge'], ['v', 'Side edge']], function (p) { return DPULL(p) && (p.door_pull === 'wedge' || p.door_pull === 'profile'); }],
      ['door_pull_gap', 'Door: gap from the corner', 'len', function (p) { return DPULL(p) && (p.door_pull === 'wedge'); }],
      ['door_pull_orient', 'Door: T-bar direction', 'sel', [['v', 'Vertical'], ['h', 'Horizontal']], function (p) { return DPULL(p) && (p.door_pull === 'tbar'); }],
      ['door_pull_gx', 'Door: gap from the side edge', 'len', function (p) { return DPULL(p) && (p.door_pull === 'tbar'); }],
      ['door_pull_gy', 'Door: gap from the top / bottom edge', 'len', function (p) { return DPULL(p) && (p.door_pull === 'tbar'); }],
      ['drawer_pull', 'Drawer pull', 'sel', [['none', 'None'], ['tbar', 'T-bar on the face'], ['wedge', 'Wedge on an edge'], ['profile', 'Full-length profile on an edge']], ctx(HAS.drawerFace)],
      ['drawer_pull_corner', 'Drawer: position', 'sel', [['center', 'Centred'], ['A', 'A — top left'], ['B', 'B — top right'], ['C', 'C — bottom left'], ['D', 'D — bottom right']], function (p) { return WPULL(p) && (p.drawer_pull !== 'none'); }],
      ['drawer_pull_edge', 'Drawer: edge at that corner', 'sel', [['h', 'Top / bottom edge'], ['v', 'Side edge']], function (p) { return WPULL(p) && ((p.drawer_pull === 'wedge' || p.drawer_pull === 'profile') && p.drawer_pull_corner !== 'center'); }],
      ['drawer_pull_gap', 'Drawer: gap from the corner', 'len', function (p) { return WPULL(p) && (p.drawer_pull === 'wedge' && p.drawer_pull_corner !== 'center'); }],
      ['drawer_pull_orient', 'Drawer: T-bar direction', 'sel', [['h', 'Horizontal'], ['v', 'Vertical']], function (p) { return WPULL(p) && (p.drawer_pull === 'tbar' && p.drawer_pull_corner !== 'center'); }],
      ['drawer_pull_gx', 'Drawer: gap from the side edge', 'len', function (p) { return WPULL(p) && (p.drawer_pull === 'tbar' && p.drawer_pull_corner !== 'center'); }],
      ['drawer_pull_gy', 'Drawer: gap from the top / bottom edge', 'len', function (p) { return WPULL(p) && (p.drawer_pull === 'tbar' && p.drawer_pull_corner !== 'center'); }],
      ['#', 'Pull sizes', function (p) { return (DPULL(p) && p.door_pull !== 'none') || (WPULL(p) && p.drawer_pull !== 'none'); }],
      ['tbar_cc', 'T-bar hole spacing', 'len', function (p) { return (DPULL(p) && p.door_pull === 'tbar') || (WPULL(p) && p.drawer_pull === 'tbar'); }],
      ['tbar_len', 'T-bar length', 'len', function (p) { return (DPULL(p) && p.door_pull === 'tbar') || (WPULL(p) && p.drawer_pull === 'tbar'); }],
      ['tbar_d', 'T-bar diameter', 'len', function (p) { return (DPULL(p) && p.door_pull === 'tbar') || (WPULL(p) && p.drawer_pull === 'tbar'); }],
      ['tbar_off', 'T-bar projection from the face', 'len', function (p) { return (DPULL(p) && p.door_pull === 'tbar') || (WPULL(p) && p.drawer_pull === 'tbar'); }],
      ['wedge_len', 'Wedge length', 'len', function (p) { return (DPULL(p) && p.door_pull === 'wedge') || (WPULL(p) && p.drawer_pull === 'wedge'); }],
      ['wedge_depth', 'Wedge depth on the edge', 'len', function (p) { return (DPULL(p) && p.door_pull === 'wedge') || (WPULL(p) && p.drawer_pull === 'wedge'); }],
      ['wedge_lip', 'Wedge lip over the face', 'len', function (p) { return (DPULL(p) && p.door_pull === 'wedge') || (WPULL(p) && p.drawer_pull === 'wedge'); }],
      ['profile_h', 'Profile height (taken off the panel)', 'len', function (p) { return (DPULL(p) && p.door_pull === 'profile') || (WPULL(p) && p.drawer_pull === 'profile'); }],
      ['profile_grip', 'Profile finger grip', 'len', function (p) { return (DPULL(p) && p.door_pull === 'profile') || (WPULL(p) && p.drawer_pull === 'profile'); }]
    ],
    motion: [
      ['#', 'Open / close in the model', function (p) { return DOOR(p) || DRAWER(p); }],
      ['door_angle', 'Side-hinged door opening angle', 'deg', ctx(HAS.sideDoor)],
      ['lift_angle', 'Lift-up door (hinged top) angle', 'deg', ctx(HAS.lift)],
      ['flap_angle', 'Drop-down flap (hinged bottom) angle', 'deg', ctx(HAS.flap)],
      ['drawer_open', 'Drawers open', 'sel', [['staircase', 'Staircase — top least, lower ones further (for show)'], ['full', 'All the way']], DRAWER],
      ['drawer_ext', 'Drawer pull-out (100 = full extension)', 'pct', DRAWER],
      ['soft_close', 'Soft-close motion when closing', 'bool', function (p) { return DOOR(p) || DRAWER(p); }],
      ['#', 'Countertop', ONFLOOR],
      ['ct_clear', 'Countertop clearance (double bullnose or dropped edge)', 'bool', ONFLOOR],
      ['ct_clear_mm', 'Top fronts stop lower by', 'len', function (p) { return ONFLOOR(p) && p.ct_clear; }]
    ],
    frame: [
      ['#', 'Face frame', function (p) { return p.construction === 'face_frame'; }],
      ['ff_t_same', 'Same as panel thickness', 'bool', 'ff'],
      ['ff_t', 'Frame thickness', 'len', function (p) { return p.construction === 'face_frame' && !p.ff_t_same; }],
      ['ff_stile', 'Outer stile width', 'len', 'ff'],
      ['ff_rail', 'Top / bottom rail width', 'len', 'ff'],
      ['ff_mid', 'Mid stile / mid rail width', 'len', 'ff'],
      ['ff_overhang', 'Frame overhang past sides', 'len', 'ff'],
      ['ff_overlay', 'Front overlay on frame', 'len', function (p) { return p.construction === 'face_frame' && p.overlay !== 'inset'; }],
      ['ff_inset_gap', 'Inset gap in frame', 'len', function (p) { return p.construction === 'face_frame' && p.overlay === 'inset'; }]
    ],
    drawers: [
      ['#', 'Drawer system', DRAWER],
      ['drawer_system', 'Runners', 'sel', [['undermount', 'Undermount, soft-close, full ext.'], ['side_mount', 'Side-mount ball-bearing, full ext.'], ['box_system', 'Box system (Blum Merivobox / Legrabox type)']], DRAWER],
      ['slide_lengths', 'Available runner lengths (NL)', 'text', DRAWER],
      ['db_clear_bottom', 'Clearance below box', 'len', DRAWER],
      ['db_clear_top', 'Clearance above box', 'len', DRAWER],
      ['db_slide_clear', 'Slide clearance (both sides together)', 'len', function (p) { return DRAWER(p) && p.drawer_system === 'side_mount'; }],
      ['#', 'Wood box', function (p) { return DRAWER(p) && (p.drawer_system !== 'box_system'); }],
      ['db_t_same', 'Box sides: same as panel thickness', 'bool', function (p) { return DRAWER(p) && (p.drawer_system !== 'box_system'); }],
      ['db_t', 'Box side thickness', 'len', function (p) { return DRAWER(p) && (p.drawer_system !== 'box_system' && !p.db_t_same); }],
      ['db_bottom_fit', 'Box bottom', 'sel', [['nested', 'Nested between the sides (flush underneath)'], ['slotted', 'Slotted into grooves (6 mm, raised 10 mm)']], function (p) { return DRAWER(p) && (p.drawer_system !== 'box_system'); }],
      ['db_bottom_t_same', 'Box bottom: same as panel thickness', 'bool', function (p) { return DRAWER(p) && (p.drawer_system !== 'box_system'); }],
      ['db_bottom_t', 'Box bottom thickness', 'len', function (p) { return DRAWER(p) && (p.drawer_system !== 'box_system' && !p.db_bottom_t_same); }],
      ['#', 'Metal box system', function (p) { return DRAWER(p) && (p.drawer_system === 'box_system'); }],
      ['bx_brand', 'System', 'sel', [['merivobox', 'Blum MERIVOBOX'], ['legrabox', 'Blum LEGRABOX']], function (p) { return DRAWER(p) && NAMED_COND.bxStd(p); }],
      ['bx_height', 'System height', 'sel', [['N', 'N — low'], ['M', 'M'], ['K', 'K'], ['E', 'E — tall (MERIVOBOX)'], ['C', 'C (LEGRABOX)'], ['F', 'F — tall (LEGRABOX)']], function (p) { return DRAWER(p) && NAMED_COND.bxStd(p); }],
      ['bx_gallery', 'Gallery rails (tall back on low sides)', 'bool', function (p) { return DRAWER(p) && NAMED_COND.bxStd(p); }],
      ['bx_gallery_back', 'Gallery back height', 'len', function (p) { return DRAWER(p) && (p.drawer_system === 'box_system' && !p.bx_custom && p.bx_gallery); }],
      ['bx_info', '', 'info', function (p) { return DRAWER(p) && NAMED_COND.bx(p); }],
      ['bx_bottom_t_same', 'Bottom & back: same as panel thickness', 'bool', function (p) { return DRAWER(p) && NAMED_COND.bx(p); }],
      ['bx_bottom_t', 'Bottom & back thickness', 'len', function (p) { return DRAWER(p) && (p.drawer_system === 'box_system' && !p.bx_bottom_t_same); }],
      ['bx_custom', 'Enter the sizes by hand', 'bool', function (p) { return DRAWER(p) && NAMED_COND.bx(p); }],
      ['bx_side_h', 'Metal side height', 'len', function (p) { return DRAWER(p) && NAMED_COND.bxCustom(p); }],
      ['bx_bottom_w_deduct', 'Bottom width = opening −', 'len', function (p) { return DRAWER(p) && NAMED_COND.bxCustom(p); }],
      ['bx_bottom_d_deduct', 'Bottom depth = NL −', 'len', function (p) { return DRAWER(p) && NAMED_COND.bxCustom(p); }],
      ['bx_back_w_deduct', 'Back width = opening −', 'len', function (p) { return DRAWER(p) && NAMED_COND.bxCustom(p); }],
      ['bx_back_h', 'Back height', 'len', function (p) { return DRAWER(p) && NAMED_COND.bxCustom(p); }]
    ],
    materials: [
      ['#', 'Materials'],
      ['mat_carcass', 'Carcass, shelves', 'mat'],
      ['mat_back', 'Back', 'mat', NOTBED],
      ['mat_front', 'Fronts', 'mat', function (p) { return p.bed || FRONT(p) || p.end_l || p.end_r || p.end_top || p.end_bottom || p.end_back; }],
      ['mat_frame', 'Face frame', 'mat', function (p) { return F_.showAll || p.construction === 'face_frame'; }],
      ['mat_drawer', 'Drawer boxes', 'mat', DRAWER],
      ['mat_inner', 'Inner drawer fronts and shoe shelves', 'mat', ctx(HAS.inner)],
      ['mat_top', 'Decorative top and crown', 'mat', function (p) { return F_.showAll || !!p.add_top || !!p.crown; }],
      ['mat_kick', 'Toe kick / plinth', 'mat', function (p) { return p.kick_type === 'integral' || p.kick_type === 'plinth' || p.kick_type === 'frame' || (p.bed && p.bed_style === 'floating'); }],
      ['mat_skin', 'Decorative side panels', 'mat', function (p) { return F_.showAll || SKINB(p); }],
      ['#', 'Visible end panels', NOTBED],
      ['end_l', 'Left side is visible', 'bool', NOTBED],
      ['end_r', 'Right side is visible', 'bool', NOTBED],
      ['end_top', 'Top is visible', 'bool', function (p) { return !p.bed && (F_.showAll || !p.panel); }],
      ['end_bottom', 'Bottom is visible', 'bool', function (p) { return !p.bed && (F_.showAll || !p.panel); }],
      ['end_back', 'Back is visible', 'bool', function (p) { return !p.bed && (F_.showAll || !p.panel); }],
      ['mat_end', 'Visible end panels', 'mat', function (p) { return p.end_l || p.end_r || p.end_top || p.end_bottom || p.end_back; }],
      ['#', 'Cut list'],
      ['grain_rule', 'Length (L) in the cut list', 'sel', [['longest', 'Longest side (box parts; fronts keep grain)'], ['design', 'Designed grain direction']]]
    ]
  };
  var NAMED_COND = {
    ff: function (p) { return p.construction === 'face_frame'; },
    bx: function (p) { return p.drawer_system === 'box_system'; },
    bxStd: function (p) { return p.drawer_system === 'box_system' && !p.bx_custom; },
    bxCustom: function (p) { return p.drawer_system === 'box_system' && p.bx_custom; }
  };

  var FRONTS = [['door', 'Door'], ['door_pair', 'Door pair'], ['drawer', 'Drawer'], ['false_front', 'False front'], ['none', 'Open'], ['same', '↑ Same door as above']];
  // rows saved as glass in 0.3.21–0.3.23 still show (glass is now a Front style)
  var OLD_FRONTS = [['glass_door', 'Glass door'], ['glass_door_pair', 'Glass door pair']];
  var INTERIORS = [['none', '—'], ['shelves', 'Shelves'], ['hang', 'Hang rail'], ['inner_drawers', 'Inner drawers'], ['shoe_pullout', 'Shoe pull-outs'], ['shoe_rack', 'Shoe rack (inclined)']];
  // interiors whose count is the row's Qty, and the count they start with
  var COUNTED = { shelves: 1, inner_drawers: 3, shoe_pullout: 2, shoe_rack: 3 };
  var HINGES = [['L', 'L'], ['R', 'R'], ['T', 'Top'], ['B', 'Bot']];


  // Picture-card choices: [value, title, subtitle, 'sides path|top-bottom path'] in a 40 × 45 box
  // (front view for joints, plan view for the back). Both apps draw them with this.
  function cardSvg(c) {
    var d = String(c[3] || '').split('|');
    return '<svg viewBox="-2 -2 44 49" aria-hidden="true"><rect x="0" y="0" width="40" height="45" fill="#f6efe4"/>' +
      '<path d="' + (d[0] || '') + '" fill="#e2c9a4" stroke="#8a6a44" stroke-width="1"/>' +
      '<path d="' + (d[1] || '') + '" fill="#c79c66" stroke="#8a6a44" stroke-width="1"/></svg>';
  }

  function cond(spec) {
    if (typeof spec === 'function') { return spec; }
    if (typeof spec === 'string') { return NAMED_COND[spec]; }
    return YES;
  }

  // ------------------------------------------------------------------ quick-pick sizes
  // Numbers are mm; '1T' / '2T' follow the panel thickness (kept in <key>_mode).
  var PICKS = {
    stretcher_w: [50, 70, 100], rear_stretcher_w: [50, 70, 100], back_recess: [0, '1T', '2T'],
    desk_t: [18, 25, 36, 38], bx_gallery_back: [160, 192, 224, 256], kick_h: [70, 100, 150], kick_setback: ['1T', '2T', 50, 60], corner_clear: [50, 70]
  };
  var MODE_KEYS = { back_recess: 'back_recess_mode', kick_setback: 'kick_setback_mode' };
  function tMult(v) { return v === '1T' ? 1 : v === '2T' ? 2 : 0; }
  // Metal box systems (same table as Params::BOX_SYSTEMS): fill the sizes from system + height.
  var BOXSYS = {
    merivobox: { heights: { N: 68.5, M: 91, K: 129, E: 192 }, bw: 51, bd: 26, kw: 51, off: 8, check: false },
    legrabox: { heights: { N: 66.5, M: 90.5, K: 128.5, C: 177, F: 241 }, bw: 35, bd: 10, kw: 38, off: 8, check: true }
  };
  function applyBox(p) {
    if (!p || p.bx_custom) { return; }
    var b = BOXSYS[p.bx_brand] || BOXSYS.merivobox;
    if (!b.heights[p.bx_height]) { p.bx_height = 'M'; }
    var side = b.heights[p.bx_height];
    p.bx_side_h = side; p.bx_bottom_w_deduct = b.bw; p.bx_bottom_d_deduct = b.bd; p.bx_back_w_deduct = b.kw;
    p.bx_back_h = p.bx_gallery ? p.bx_gallery_back : side - b.off;
  }
  // Width taken by the sides (and decorative side panels fitted inside the width).
  function innerExtra(p) {
    var x = 2 * p.t;
    if (!p.fridge && p.skin_fit !== 'add') { x += (p.skin_l ? skinT(p) : 0) + (p.skin_r ? skinT(p) : 0); }
    return x;
  }
  function skinT(p) { return p.skin_t_same !== false ? p.t : p.skin_t; }

  // ---- material rows that can follow another material ("Same as carcass / fronts"): offered
  // as the first cards of the material picker (both apps). Stored as before: <key>_same,
  // mat_back_front, mat_end_same (same as fronts), mat_inner_same.
  var MAT_LINKS = {
    mat_back: ['carcass', 'front'], mat_front: ['carcass'], mat_frame: ['carcass'], mat_drawer: ['carcass'], mat_top: ['carcass'],
    mat_kick: ['carcass'], mat_skin: ['carcass'], mat_end: ['front'], mat_inner: ['carcass']
  };
  var LINK_KEY = { carcass: 'mat_carcass', front: 'mat_front' };
  var LINK_LABEL = { carcass: 'Same as carcass', front: 'Same as fronts' };
  // what this row follows now: 'carcass', 'front' or null (its own material)
  function matLink(p, key) {
    if (!MAT_LINKS[key] || p.panel) { return null; }
    if (key === 'mat_back' && p.mat_back_front === true) { return 'front'; }
    if (key === 'mat_end') { return p.mat_end_same !== false ? 'front' : null; }
    return p[key + '_same'] !== false ? 'carcass' : null;
  }
  // link the row (link = 'carcass' | 'front') or give it its own material (link null, name)
  function setMatLink(p, key, link, name) {
    if (key === 'mat_back') { delete p.mat_back_front; }
    if (link === 'front' && key === 'mat_back') { p.mat_back_front = true; p.mat_back_same = false; }
    else if (key === 'mat_end') { p.mat_end_same = link === 'front'; }
    else if (MAT_LINKS[key]) { p[key + '_same'] = link === 'carcass'; }
    p[key] = link ? p[LINK_KEY[link]] : name;
    followMats(p);
  }
  // rows that follow the carcass / fronts take their material again
  function followMats(p) {
    if (matLink(p, 'mat_front')) { p.mat_front = p.mat_carcass; }
    Object.keys(MAT_LINKS).forEach(function (k) {
      var l = k === 'mat_front' ? null : matLink(p, k);
      if (l) { p[k] = p[LINK_KEY[l]]; }
    });
  }

  // stone tops (look only): a picture of the stone, 1200 mm across (ui/stone/, both apps)
  var STONE_TEX = { 'PanelPro Stone White Marble': 'marble_white', 'PanelPro Stone Black Marble': 'marble_black',
    'PanelPro Stone Grey Granite': 'granite_grey', 'PanelPro Stone Black Granite': 'granite_black' };
  var STONE_AVG = { marble_white: '#eceae4', marble_black: '#1e1e20', granite_grey: '#80807e', granite_black: '#262628' };
  function stoneInfo(name) {
    var k = STONE_TEX[name];
    return k ? { color: '#ffffff', avg: STONE_AVG[k], alpha: 1, thumb: 'stone/' + k + '.jpg', tex_w: 1200, tex_h: 1200 } : null;
  }

  window.PPFields = {
    stoneInfo: stoneInfo,
    MAT_LINKS: MAT_LINKS, LINK_KEY: LINK_KEY, LINK_LABEL: LINK_LABEL, matLink: matLink, setMatLink: setMatLink, followMats: followMats,
    SECTIONS: SECTIONS, NAMED_COND: NAMED_COND, cond: cond, YES: YES, SKIN: SKIN, DECO: DECO, FRIDGE: FRIDGE, PANEL: PANEL,
    FRONTS: FRONTS, OLD_FRONTS: OLD_FRONTS, INTERIORS: INTERIORS, HINGES: HINGES, COUNTED: COUNTED,
    PICKS: PICKS, MODE_KEYS: MODE_KEYS, tMult: tMult, BOXSYS: BOXSYS, applyBox: applyBox,
    innerExtra: innerExtra, skinT: skinT, HAS: HAS, ctx: ctx, cardSvg: cardSvg,
    // where a setting's show-condition sits: after the choices for 'sel' and 'cards'
    condOf: function (d) { return cond(d[2] === 'sel' || d[2] === 'cards' ? d[4] : d[3]); }
  };
  // "Show all settings": both apps set PPFields.showAll; the context rules read it here
  Object.defineProperty(window.PPFields, 'showAll', { get: function () { return F_.showAll; }, set: function (v) { F_.showAll = !!v; } });
})();
