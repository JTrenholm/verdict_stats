import test from 'node:test';
import assert from 'node:assert/strict';
import {
  decideTouchSliderGesture,
  snapSliderValue,
  valueFromRelativeDrag,
  valueFromTrackPosition,
} from './sliderGesture';
import { isScrollActive } from './scrollGuard';

test('Vertical and slightly diagonal touch swipes lock as scroll and never trigger slider drag', () => {
  // Straight vertical swipe down on thumb
  assert.equal(
    decideTouchSliderGesture({
      dx: 1,
      dy: 10,
      startedOnThumb: true,
      wasScrollingAtDown: false,
    }),
    'scroll'
  );

  // Diagonal scroll (12px vertical, 8px horizontal) locks as scroll
  assert.equal(
    decideTouchSliderGesture({
      dx: 8,
      dy: -12,
      startedOnThumb: false,
      wasScrollingAtDown: false,
    }),
    'scroll'
  );

  // Small jitter (3px, 2px) remains pending (does not jump slider)
  assert.equal(
    decideTouchSliderGesture({
      dx: 3,
      dy: 2,
      startedOnThumb: true,
      wasScrollingAtDown: false,
    }),
    'pending'
  );
});

test('Deliberate horizontal touch swipes lock as drag with stricter guard when off-thumb or braking scroll', () => {
  // Grabbing thumb and dragging horizontally 8px locks as drag
  assert.equal(
    decideTouchSliderGesture({
      dx: 8,
      dy: 2,
      startedOnThumb: true,
      wasScrollingAtDown: false,
    }),
    'drag'
  );

  // Off-thumb 8px horizontal jitter stays pending; 14px horizontal locks as drag
  assert.equal(
    decideTouchSliderGesture({
      dx: 8,
      dy: 2,
      startedOnThumb: false,
      wasScrollingAtDown: false,
    }),
    'pending'
  );
  assert.equal(
    decideTouchSliderGesture({
      dx: -14,
      dy: 2,
      startedOnThumb: false,
      wasScrollingAtDown: false,
    }),
    'drag'
  );

  // Touch landing while page is actively scrolling refuses drag on minor movement
  assert.equal(
    decideTouchSliderGesture({
      dx: 12,
      dy: 2,
      startedOnThumb: true,
      wasScrollingAtDown: true,
    }),
    'pending'
  );
  assert.equal(
    decideTouchSliderGesture({
      dx: 4,
      dy: 8,
      startedOnThumb: true,
      wasScrollingAtDown: true,
    }),
    'scroll'
  );
});

test('Slider value snapping, absolute seek, and relative drag clamp cleanly without float drift', () => {
  assert.equal(snapSliderValue(50.4, 1, 99, 1), 50);
  assert.equal(snapSliderValue(-10, -4, 4, 1), -4);
  assert.equal(snapSliderValue(999, 2, 98, 1), 98);
  assert.equal(snapSliderValue(0.30000000004, 0, 1, 0.1), 0.3);

  assert.equal(valueFromTrackPosition(150, 50, 200, 0, 100, 1), 50);
  assert.equal(valueFromTrackPosition(50, 50, 200, -4, 4, 1), -4);
  assert.equal(valueFromTrackPosition(250, 50, 200, -4, 4, 1), 4);

  // Relative drag from 50% by +20px on a 200px track nudges +10 (to 60), never jumps to finger X
  assert.equal(valueFromRelativeDrag(50, 20, 200, 0, 100, 1), 60);
  assert.equal(valueFromRelativeDrag(0, -50, 200, -4, 4, 1), -2);
});

test('isScrollActive identifies active momentum scroll within 90ms window', () => {
  assert.equal(isScrollActive(1050, 1000), true);
  assert.equal(isScrollActive(1089, 1000), true);
  assert.equal(isScrollActive(1100, 1000), false);
});
