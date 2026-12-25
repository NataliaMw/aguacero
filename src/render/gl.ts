export type Program = {
  use: () => void
  set: (name: string, ...values: number[]) => void
  matrix: (name: string, value: Float32Array) => void
  sampler: (name: string, unit: number) => void
  array: (name: string, size: 1 | 2 | 4, values: Float32Array) => void
}

export function program(gl: WebGL2RenderingContext, vertex: string, fragment: string): Program {
  const handle = gl.createProgram()!
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, `#version 300 es\nprecision highp float;\nprecision highp sampler2D;\n${source}`)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? 'shader')
    gl.attachShader(handle, shader)
  }
  gl.linkProgram(handle)
  if (!gl.getProgramParameter(handle, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(handle) ?? 'link')
  const cache = new Map<string, WebGLUniformLocation | null>()
  const at = (name: string) => {
    if (!cache.has(name)) cache.set(name, gl.getUniformLocation(handle, name))
    return cache.get(name)!
  }
  return {
    use: () => gl.useProgram(handle),
    set: (name, ...values) => {
      if (values.length === 1) gl.uniform1f(at(name), values[0])
      else if (values.length === 2) gl.uniform2f(at(name), values[0], values[1])
      else if (values.length === 3) gl.uniform3f(at(name), values[0], values[1], values[2])
      else gl.uniform4f(at(name), values[0], values[1], values[2], values[3])
    },
    sampler: (name, unit) => gl.uniform1i(at(name), unit),
    matrix: (name, value) => gl.uniformMatrix4fv(at(name), false, value),
    array: (name, size, values) => {
      if (size === 1) gl.uniform1fv(at(name), values)
      else if (size === 2) gl.uniform2fv(at(name), values)
      else gl.uniform4fv(at(name), values)
    },
  }
}

export type Mesh = { draw: (count?: number) => void; update: (data: Float32Array) => void }

export function mesh(gl: WebGL2RenderingContext, layout: number[], usage: number = gl.STATIC_DRAW): Mesh {
  const vao = gl.createVertexArray()!
  const buffer = gl.createBuffer()!
  const stride = layout.reduce((a, b) => a + b, 0)
  gl.bindVertexArray(vao)
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  let offset = 0
  layout.forEach((size, location) => {
    gl.enableVertexAttribArray(location)
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, stride * 4, offset * 4)
    offset += size
  })
  gl.bindVertexArray(null)
  let vertices = 0
  return {
    update: data => {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      gl.bufferData(gl.ARRAY_BUFFER, data, usage)
      vertices = data.length / stride
    },
    draw: count => {
      if (!vertices) return
      gl.bindVertexArray(vao)
      gl.drawArrays(gl.TRIANGLES, 0, count ?? vertices)
    },
  }
}

export function floatTexture(gl: WebGL2RenderingContext, unit: number) {
  const texture = gl.createTexture()!
  gl.activeTexture(gl.TEXTURE0 + unit)
  gl.bindTexture(gl.TEXTURE_2D, texture)
  for (const key of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, key, gl.NEAREST)
  for (const key of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, key, gl.CLAMP_TO_EDGE)
  return (width: number, height: number, data: Float32Array) => {
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, width, height, 0, gl.RGBA, gl.FLOAT, data)
  }
}

export function noiseTexture(gl: WebGL2RenderingContext, unit: number) {
  gl.activeTexture(gl.TEXTURE0 + unit)
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
  const size = 256
  let seed = 7
  const data = Uint8Array.from({ length: size * size }, () => {
    seed = (seed * 48271) % 2147483647
    return seed % 256
  })
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, size, size, 0, gl.RED, gl.UNSIGNED_BYTE, data)
  for (const key of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, key, gl.LINEAR)
  for (const key of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, key, gl.REPEAT)
}
