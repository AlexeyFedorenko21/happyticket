const C3 = self.C3;
self.C3_GetObjectRefTable = function () {
	return [
		C3.Plugins.Sprite,
		C3.Plugins.Text,
		C3.Plugins.TiledBg,
		C3.Plugins.Mouse,
		C3.Plugins.NinePatch,
		C3.Plugins.TextBox
	];
};
self.C3_JsPropNameTable = [
	{button: 0},
	{background: 0},
	{text: 0},
	{mask: 0},
	{color: 0},
	{tree: 0},
	{train: 0},
	{waterfall: 0},
	{Mouse: 0},
	{leaderboard: 0},
	{leader_field: 0},
	{tile: 0},
	{map: 0},
	{build_field: 0},
	{events: 0},
	{resource: 0},
	{end: 0},
	{finance: 0},
	{input_credit: 0},
	{input_vklad: 0},
	{bar: 0}
];

self.InstanceType = {
	button: class extends self.ISpriteInstance {},
	background: class extends self.ISpriteInstance {},
	text: class extends self.ITextInstance {},
	mask: class extends self.ITiledBackgroundInstance {},
	color: class extends self.ITiledBackgroundInstance {},
	tree: class extends self.ISpriteInstance {},
	train: class extends self.ISpriteInstance {},
	waterfall: class extends self.ISpriteInstance {},
	Mouse: class extends self.IInstance {},
	leaderboard: class extends self.ISpriteInstance {},
	leader_field: class extends self.I9PatchInstance {},
	tile: class extends self.ISpriteInstance {},
	map: class extends self.ISpriteInstance {},
	build_field: class extends self.I9PatchInstance {},
	events: class extends self.ISpriteInstance {},
	resource: class extends self.ISpriteInstance {},
	end: class extends self.ISpriteInstance {},
	finance: class extends self.ISpriteInstance {},
	input_credit: class extends self.ITextInputInstance {},
	input_vklad: class extends self.ITextInputInstance {},
	bar: class extends self.ISpriteInstance {}
}