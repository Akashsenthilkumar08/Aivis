#!/usr/bin/env python3
"""
A simple Turtle graphics example that draws a colorful spiral.
"""

import turtle
import colorsys

# ----------------- Screen Setup -----------------
screen = turtle.Screen()
screen.title("Turtle Spiral Demo")
screen.bgcolor("black")

# ----------------- Turtle Setup -----------------
pen = turtle.Turtle()
pen.speed(0)          # Fastest drawing speed
pen.width(2)

# ----------------- Spiral Drawing -----------------
num_steps = 200
step_length = 2
turn_angle = 91   # Slightly more than 90° to create a spiral

for i in range(num_steps):
    # Calculate hue: cycle through 0-1 over the loop
    hue = i / num_steps
    # Convert HSV to RGB and set the pen color
    r, g, b = colorsys.hsv_to_rgb(hue, 1, 1)
    pen.color(r, g, b)

    # Draw segment
    pen.forward(step_length)
    pen.right(turn_angle)

# ----------------- End -----------------
turtle.done()