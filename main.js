import { mat4 } from 'https://unpkg.com/wgpu-matrix@3.0.0/dist/3.x/wgpu-matrix.module.js';

const cubeVertexSize = 4 * 10;
const cubePositionOffset = 0;
const cubeUVOffset = 4 * 8;
const cubeVertexCount = 36;
const cameraDistance = 4;
const verticalFieldOfView = (2 * Math.PI) / 5;
const cubeSpeed = 2.15;

const cubeVertexArray = new Float32Array([
	// float4 position, float4 color, float2 uv,
	1, -1, 1, 1,   1, 0, 1, 1,  0, 1,
	-1, -1, 1, 1,  0, 0, 1, 1,  1, 1,
	-1, -1, -1, 1, 0, 0, 0, 1,  1, 0,
	1, -1, -1, 1,  1, 0, 0, 1,  0, 0,
	1, -1, 1, 1,   1, 0, 1, 1,  0, 1,
	-1, -1, -1, 1, 0, 0, 0, 1,  1, 0,

	1, 1, 1, 1,    1, 1, 1, 1,  0, 1,
	1, -1, 1, 1,   1, 0, 1, 1,  1, 1,
	1, -1, -1, 1,  1, 0, 0, 1,  1, 0,
	1, 1, -1, 1,   1, 1, 0, 1,  0, 0,
	1, 1, 1, 1,    1, 1, 1, 1,  0, 1,
	1, -1, -1, 1,  1, 0, 0, 1,  1, 0,

	-1, 1, 1, 1,   0, 1, 1, 1,  0, 1,
	1, 1, 1, 1,    1, 1, 1, 1,  1, 1,
	1, 1, -1, 1,   1, 1, 0, 1,  1, 0,
	-1, 1, -1, 1,  0, 1, 0, 1,  0, 0,
	-1, 1, 1, 1,   0, 1, 1, 1,  0, 1,
	1, 1, -1, 1,   1, 1, 0, 1,  1, 0,

	-1, -1, 1, 1,  0, 0, 1, 1,  0, 1,
	-1, 1, 1, 1,   0, 1, 1, 1,  1, 1,
	-1, 1, -1, 1,  0, 1, 0, 1,  1, 0,
	-1, -1, -1, 1, 0, 0, 0, 1,  0, 0,
	-1, -1, 1, 1,  0, 0, 1, 1,  0, 1,
	-1, 1, -1, 1,  0, 1, 0, 1,  1, 0,

	1, 1, 1, 1,    1, 1, 1, 1,  0, 1,
	-1, 1, 1, 1,   0, 1, 1, 1,  1, 1,
	-1, -1, 1, 1,  0, 0, 1, 1,  1, 0,
	-1, -1, 1, 1,  0, 0, 1, 1,  1, 0,
	1, -1, 1, 1,   1, 0, 1, 1,  0, 0,
	1, 1, 1, 1,    1, 1, 1, 1,  0, 1,

	1, -1, -1, 1,  1, 0, 0, 1,  0, 1,
	-1, -1, -1, 1, 0, 0, 0, 1,  1, 1,
	-1, 1, -1, 1,  0, 1, 0, 1,  1, 0,
	1, 1, -1, 1,   1, 1, 0, 1,  0, 0,
	1, -1, -1, 1,  1, 0, 0, 1,  0, 1,
	-1, 1, -1, 1,  0, 1, 0, 1,  1, 0,
]);

const cubeLocalVertices = [
	[-1, -1, -1],
	[1, -1, -1],
	[-1, 1, -1],
	[1, 1, -1],
	[-1, -1, 1],
	[1, -1, 1],
	[-1, 1, 1],
	[1, 1, 1],
];

const basicVertWGSL = `
struct Uniforms {
	modelViewProjectionMatrix : mat4x4f,
}
@binding(0) @group(0) var<uniform> uniforms : Uniforms;

struct VertexOutput {
	@builtin(position) Position : vec4f,
	@location(0) fragUV : vec2f,
	@location(1) fragPosition: vec4f,
}

@vertex
fn main(
	@location(0) position : vec4f,
	@location(1) uv : vec2f
) -> VertexOutput {
	var output : VertexOutput;
	output.Position = uniforms.modelViewProjectionMatrix * position;
	output.fragUV = uv;
	output.fragPosition = 0.5 * (position + vec4(1.0, 1.0, 1.0, 1.0));
	return output;
}
`;

const vertexPositionColorWGSL = `
@fragment
fn main(
	@location(0) fragUV: vec2f,
	@location(1) fragPosition: vec4f
) -> @location(0) vec4f {
	return fragPosition;
}
`;

function rotatePointAroundAxis([x, y, z], axis, angle) {
	const axisLength = Math.hypot(axis.x, axis.y, axis.z);
	if (!axisLength) {
		return [x, y, z];
	}

	const kx = axis.x / axisLength;
	const ky = axis.y / axisLength;
	const kz = axis.z / axisLength;
	const cosAngle = Math.cos(angle);
	const sinAngle = Math.sin(angle);
	const dot = x * kx + y * ky + z * kz;

	return [
		x * cosAngle + (ky * z - kz * y) * sinAngle + kx * dot * (1 - cosAngle),
		y * cosAngle + (kz * x - kx * z) * sinAngle + ky * dot * (1 - cosAngle),
		z * cosAngle + (kx * y - ky * x) * sinAngle + kz * dot * (1 - cosAngle),
	];
}

async function init() {
	if (!window.isSecureContext && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
		throw new Error('WebGPU requires a secure context. Open the sample through http://localhost instead of a local file.');
	}

	if (!navigator.gpu) {
		throw new Error('This browser does not support WebGPU. Try a recent Chrome or Edge build.');
	}

	const adapter = await navigator.gpu.requestAdapter();
	if (!adapter) {
		throw new Error('No suitable WebGPU adapter was found.');
	}

	const device = await adapter.requestDevice();

	const canvas = document.querySelector('canvas');
	const context = canvas.getContext('webgpu');
	const presentationFormat = navigator.gpu.getPreferredCanvasFormat();

	let depthTexture;
	let projectionMatrix = mat4.create();
	let aspect = 1;

	context.configure({
		device,
		format: presentationFormat,
		alphaMode: 'premultiplied',
	});

	// Create a vertex buffer from the cube data.
	const verticesBuffer = device.createBuffer({
		size: cubeVertexArray.byteLength,
		usage: GPUBufferUsage.VERTEX,
		mappedAtCreation: true,
	});
	new Float32Array(verticesBuffer.getMappedRange()).set(cubeVertexArray);
	verticesBuffer.unmap();

	const pipeline = device.createRenderPipeline({
		layout: 'auto',
		vertex: {
			module: device.createShaderModule({
				code: basicVertWGSL,
			}),
			buffers: [
				{
					arrayStride: cubeVertexSize,
					attributes: [
						{
							// position
							shaderLocation: 0,
							offset: cubePositionOffset,
							format: 'float32x4',
						},
						{
							// uv
							shaderLocation: 1,
							offset: cubeUVOffset,
							format: 'float32x2',
						},
					],
				},
			],
		},
		fragment: {
			module: device.createShaderModule({
				code: vertexPositionColorWGSL,
			}),
			targets: [
				{
					format: presentationFormat,
				},
			],
		},
		primitive: {
			topology: 'triangle-list',
			cullMode: 'back',
		},
		depthStencil: {
			depthWriteEnabled: true,
			depthCompare: 'less',
			format: 'depth24plus',
		},
	});

	const uniformBufferSize = 4 * 16; // 4x4 matrix
	const uniformBuffer = device.createBuffer({
		size: uniformBufferSize,
		usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
	});

	const uniformBindGroup = device.createBindGroup({
		layout: pipeline.getBindGroupLayout(0),
		entries: [{ binding: 0, resource: uniformBuffer }],
	});

	const renderPassDescriptor = {
		colorAttachments: [
			{
				view: undefined, // Assigned later
				clearValue: { r: 0.5, g: 0.5, b: 0.5, a: 1.0 },
				loadOp: 'clear',
				storeOp: 'store',
			},
		],
		depthStencilAttachment: {
			view: undefined, // Assigned after the depth texture is created
			depthClearValue: 1.0,
			depthLoadOp: 'clear',
			depthStoreOp: 'store',
		},
	};

	const modelViewProjectionMatrix = mat4.create();
	const cubePosition = { x: 0, y: 0 };
	const initialAngle = Math.random() * Math.PI * 2;
	const cubeVelocity = {
		x: Math.cos(initialAngle) * cubeSpeed,
		y: Math.sin(initialAngle) * cubeSpeed,
	};
	let lastFrameTime = 0;

	function resizePresentation() {
		const devicePixelRatio = window.devicePixelRatio || 1;
		const width = Math.max(1, Math.floor(canvas.clientWidth * devicePixelRatio));
		const height = Math.max(1, Math.floor(canvas.clientHeight * devicePixelRatio));

		if (canvas.width === width && canvas.height === height && depthTexture) {
			return;
		}

		canvas.width = width;
		canvas.height = height;
		aspect = width / height;
		projectionMatrix = mat4.perspective(verticalFieldOfView, aspect, 1, 100.0);

		depthTexture?.destroy();
		depthTexture = device.createTexture({
			size: [width, height],
			format: 'depth24plus',
			usage: GPUTextureUsage.RENDER_ATTACHMENT,
		});

		renderPassDescriptor.depthStencilAttachment.view = depthTexture.createView();
	}

	function getMovementBounds(now) {
		const axis = { x: Math.sin(now), y: Math.cos(now), z: 0 };
		const tanHalfY = Math.tan(verticalFieldOfView / 2);
		const tanHalfX = tanHalfY * aspect;
		let minX = -Infinity;
		let maxX = Infinity;
		let minY = -Infinity;
		let maxY = Infinity;

		// Use the rotated cube vertices to keep the visible silhouette inside the viewport.
		cubeLocalVertices.forEach((vertex) => {
			const [rotatedX, rotatedY, rotatedZ] = rotatePointAroundAxis(vertex, axis, 1);
			const depth = cameraDistance - rotatedZ;

			minX = Math.max(minX, -tanHalfX * depth - rotatedX);
			maxX = Math.min(maxX, tanHalfX * depth - rotatedX);
			minY = Math.max(minY, -tanHalfY * depth - rotatedY);
			maxY = Math.min(maxY, tanHalfY * depth - rotatedY);
		});

		return { minX, maxX, minY, maxY };
	}

	function reflectAxis(position, velocity, min, max) {
		if (max <= min) {
			return { position: 0, velocity };
		}

		let nextPosition = position;
		let nextVelocity = velocity;

		while (nextPosition < min || nextPosition > max) {
			if (nextPosition < min) {
				nextPosition = min + (min - nextPosition);
				nextVelocity = Math.abs(nextVelocity);
				continue;
			}

			nextPosition = max - (nextPosition - max);
			nextVelocity = -Math.abs(nextVelocity);
		}

		return { position: nextPosition, velocity: nextVelocity };
	}

	function updateCubeMotion(deltaTime, now) {
		const bounds = getMovementBounds(now);
		const nextX = cubePosition.x + cubeVelocity.x * deltaTime;
		const nextY = cubePosition.y + cubeVelocity.y * deltaTime;
		const reflectedX = reflectAxis(nextX, cubeVelocity.x, bounds.minX, bounds.maxX);
		const reflectedY = reflectAxis(nextY, cubeVelocity.y, bounds.minY, bounds.maxY);

		cubePosition.x = reflectedX.position;
		cubePosition.y = reflectedY.position;
		cubeVelocity.x = reflectedX.velocity;
		cubeVelocity.y = reflectedY.velocity;
	}

	function getTransformationMatrix(now) {
		const viewMatrix = mat4.identity();
		mat4.translate(viewMatrix, [cubePosition.x, cubePosition.y, -cameraDistance], viewMatrix);
		mat4.rotate(viewMatrix, [Math.sin(now), Math.cos(now), 0], 1, viewMatrix);

		mat4.multiply(projectionMatrix, viewMatrix, modelViewProjectionMatrix);

		return modelViewProjectionMatrix;
	}

	function frame(timestamp) {
		resizePresentation();

		const now = timestamp * 0.001;
		const deltaTime = lastFrameTime ? Math.min(now - lastFrameTime, 0.05) : 0;
		lastFrameTime = now;

		updateCubeMotion(deltaTime, now);

		const transformationMatrix = getTransformationMatrix(now);
		device.queue.writeBuffer(
			uniformBuffer,
			0,
			transformationMatrix.buffer,
			transformationMatrix.byteOffset,
			transformationMatrix.byteLength
		);
		renderPassDescriptor.colorAttachments[0].view = context
			.getCurrentTexture()
			.createView();

		const commandEncoder = device.createCommandEncoder();
		const passEncoder = commandEncoder.beginRenderPass(renderPassDescriptor);
		passEncoder.setPipeline(pipeline);
		passEncoder.setBindGroup(0, uniformBindGroup);
		passEncoder.setVertexBuffer(0, verticesBuffer);
		passEncoder.draw(cubeVertexCount);
		passEncoder.end();
		device.queue.submit([commandEncoder.finish()]);

		requestAnimationFrame(frame);
	}
	requestAnimationFrame(frame);
}

init().catch((error) => {
	console.error(error);
});
