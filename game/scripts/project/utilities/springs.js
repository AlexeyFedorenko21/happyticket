export default class Springs {
	runtime;
	position;
	velocity;
	goalPosition;
	frequency;
	damping;
	
	constructor(runtime, position, velocity, goalPosition, frequency, damping) {
		this.runtime = runtime;
		this.position = position;
		this.velocity = velocity;
		this.goalPosition = goalPosition;
		this.frequency = frequency;
		this.damping = damping;
	}
	
	set_position(position) {
		this.position = position;
	}
	
	offset_position(position) {
		this.position += position;
	}
	
	get_position() {
		return this.position;
	}
	
	set_velocity(velocity) {
		this.velocity = velocity;
	}
	
	offset_velocity(velocity) {
		this.velocity += velocity;
	}
	
	set_goal_position(goalPosition) {
		this.goalPosition = goalPosition;
	}
	
	offset_goal_position(goalPosition) {
		this.goalPosition += goalPosition;
	}
	
	tick() {
		this.velocity = calc_damped_simple_harmonic_motion(
			this.position,
			this.velocity,
			this.goalPosition,
			this.runtime.dt,
			this.frequency,
			this.damping,
		);
		this.position += this.velocity;
	}
}

function springing(velocity, a, b, dampeningRatio, speed) {
	
	let resultVelocity = velocity * dampeningRatio;
	
	resultVelocity += (b - a) * speed;
	
	return resultVelocity;
}

function calc_damped_simple_harmonic_motion(position, velocity, equilibriumPosition, deltaTime,	angularFrequency, dampingRatio) {
	let resultVelocity = velocity * dampingRatio;
	resultVelocity += (equilibriumPosition - position) * angularFrequency * deltaTime;
	return resultVelocity;
}