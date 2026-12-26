import { describe, expect, test } from 'vitest';
import { autoStartFor, chipTier, hardwareTier } from '../src/core/hardware';

describe('first-visit graphics guess', () => {
  const cases: Array<[string, 'high' | 'medium' | 'low']> = [
    ['ANGLE (NVIDIA, NVIDIA GeForce RTX 3070 (0x00002484) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'high'],
    ['ANGLE (NVIDIA, NVIDIA GeForce GTX 1650 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'high'],
    ['ANGLE (NVIDIA, NVIDIA GeForce GTX 1050 Ti Direct3D11 vs_5_0 ps_5_0, D3D11)', 'high'],
    ['ANGLE (AMD, AMD Radeon RX 6700 XT Direct3D11 vs_5_0 ps_5_0, D3D11)', 'high'],
    ['ANGLE (Intel, Intel(R) Arc(TM) A770 Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', 'high'],
    ['ANGLE (Apple, ANGLE Metal Renderer: Apple M2 Max, Unspecified Version)', 'high'],
    ['ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001681) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'medium'],
    ['ANGLE (AMD, AMD Radeon(TM) Vega 8 Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', 'medium'],
    ['ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x00009A49) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'medium'],
    ['ANGLE (Intel, Intel(R) Arc(TM) Graphics (0x00007D55) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'medium'],
    ['ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)', 'medium'],
    ['Apple GPU', 'medium'],
    ['', 'medium'],
    ['ANGLE (Intel, Intel(R) UHD Graphics 620 (0x00005917) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'low'],
    ['ANGLE (Intel, Intel(R) HD Graphics 520 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'low'],
    ['ANGLE (NVIDIA, NVIDIA GeForce MX450 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'low'],
    ['ANGLE (NVIDIA, NVIDIA GeForce 940MX Direct3D11 vs_5_0 ps_5_0, D3D11)', 'low'],
    ['ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)', 'low'],
    ['ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0, D3D11)', 'low'],
    ['Adreno (TM) 740', 'low'],
  ];
  test.each(cases)('%s -> %s', (gpu, tier) => {
    expect(chipTier(gpu)).toBe(tier);
  });

  test('few cores or little memory move the guess down one step', () => {
    const gpu = 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3070 Direct3D11)';
    expect(hardwareTier({ gpu, cores: 16, memory: 8 })).toBe('high');
    expect(hardwareTier({ gpu, cores: 4, memory: 8 })).toBe('medium');
    expect(hardwareTier({ gpu, cores: 16, memory: 4 })).toBe('medium');
    expect(hardwareTier({ gpu: 'Intel(R) UHD Graphics 620', cores: 2 })).toBe('low');
  });

  test('phones and tablets start low', () => {
    expect(hardwareTier({ gpu: 'Apple GPU', mobile: true })).toBe('low');
  });

  test('each tier gives Auto a sensible start', () => {
    expect(autoStartFor('high')).toMatchObject({ scale: 1, shadows: true, slow: 0, fast: 0 });
    expect(autoStartFor('medium')).toMatchObject({ scale: 0.85, shadows: true });
    expect(autoStartFor('low')).toMatchObject({ scale: 0.7, shadows: false });
  });
});
