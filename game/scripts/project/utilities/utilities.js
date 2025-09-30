// Создание иерархии объектов
export function create_hierarchy (parent, child, opts={
	transformX: true,
	transformY: true,
	transformWidth: true,
	transformHeight: true,
	//transformAngle: true,
	destroyWithParent: true,
}) {
	parent.addChild(child, opts);
}

// Прикрепление одного объекта к другому
export function attach_to_object(instance, object, opts={isX: true, isY: true, isW: true, isH: true, isA: true}) {
	const {isX = false, isY = false, isW = false, isH = false, isA = false} = opts;
	
	const objectBBox = object.getBoundingBox();
	if (isX) instance.x = objectBBox.left;
	if (isY) instance.y = objectBBox.top;
	if (isW) instance.width = object.width;
	if (isH) instance.height = object.height;
	if (isA) instance.angle = object.angle;
	
	const instanceBBox = instance.getBoundingBox();
	if (isX) instance.x += instance.x - instanceBBox.left;
	if (isY) instance.y += instance.y - instanceBBox.top;
	
	create_hierarchy(object, instance);
}

export function lerp_dt(a, b, t, dt) {
	const nt = 1 - Math.pow(t, dt);
	return a + (nt * (b - a));
}

export function clamp(x, a, b) {
	if (x < a) return a;
	if (x > b) return b;
	return x;
}