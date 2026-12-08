/*
 * This file is part of DeskHop (https://github.com/hrvach/deskhop).
 * Copyright (c) 2025 Hrvoje Cavrak
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, version 3.
 *
 * See the file LICENSE for the full license text.
 */

#include "main.h"
#include <math.h>

#define MACOS_SWITCH_MOVE_X 10
#define MACOS_SWITCH_MOVE_COUNT 5
#define ACCEL_POINTS 7

static inline bool is_vertical_layout(const output_t *output) {
    return (output->pos == TOP || output->pos == BOTTOM);
}

static inline bool parse_edge_target(uint8_t target, int *out_idx, uint32_t *screen_idx) {
    switch (target) {
        case EDGE_TARGET_A1: *out_idx = OUTPUT_A; *screen_idx = 1; return true;
        case EDGE_TARGET_A2: *out_idx = OUTPUT_A; *screen_idx = 2; return true;
        case EDGE_TARGET_B1: *out_idx = OUTPUT_B; *screen_idx = 1; return true;
        case EDGE_TARGET_B2: *out_idx = OUTPUT_B; *screen_idx = 2; return true;
        default: return false;
    }
}

static inline bool get_custom_right_edge_target(const output_t *output, int *out_idx, uint32_t *screen_idx) {
    int target_out = 0;
    uint32_t target_screen = 1;
    if (!parse_edge_target(global_state.config.right_edge_target[output->number], &target_out, &target_screen))
        return false;

    /* Ignore self-target */
    if (target_out == (int)output->number && target_screen == output->screen_index)
        return false;

    /* For multi-screen local output, only trigger cross-PC right-edge target from the rightmost local screen */
    if (target_out != (int)output->number && output->screen_index < output->screen_count)
        return false;

    if (out_idx)
        *out_idx = target_out;
    if (screen_idx)
        *screen_idx = target_screen;
    return true;
}

uint16_t get_jump_threshold(output_t *output, enum screen_pos_e direction) {
    const uint16_t NO_JUMP_THRESHOLD = 0;
    int target_out = 0;

    if (is_vertical_layout(output)) {
        if ((direction == TOP || direction == BOTTOM) && output->pos != direction)
            return global_state.config.jump_threshold;

        if (direction == RIGHT
            && get_custom_right_edge_target(output, &target_out, NULL)
            && target_out != (int)output->number)
            return global_state.config.jump_threshold;

        return NO_JUMP_THRESHOLD;
    }

    if (direction == RIGHT && get_custom_right_edge_target(output, &target_out, NULL))
        return (target_out != (int)output->number) ? global_state.config.jump_threshold : NO_JUMP_THRESHOLD;

    /* If on non-main local screen, every possible switch is local */
    if (output->screen_index > 1)
        return NO_JUMP_THRESHOLD;

    /* If on main screen but going away from the border, switch is local */
    if (output->pos == direction && output->screen_index == 1)
        return NO_JUMP_THRESHOLD;

    /* ... in all other cases, switch is non-local (jump to another pc) */
    return global_state.config.jump_threshold;
}

/* Check if our upcoming mouse movement would result in having to switch outputs */
enum screen_pos_e is_screen_switch_needed(output_t *output, int pos_x, int offset_x, int pos_y, int offset_y) {
    if (is_vertical_layout(output)) {
        bool has_right_custom = get_custom_right_edge_target(output, NULL, NULL);
        bool hit_right = (offset_x > 0
                          && (output->screen_index < output->screen_count || has_right_custom)
                          && pos_x + offset_x > MAX_SCREEN_COORD + get_jump_threshold(output, RIGHT));
        bool hit_left = (offset_x < 0
                         && output->screen_index > 1
                         && pos_x + offset_x < MIN_SCREEN_COORD);

        enum screen_pos_e v_dir = NONE;
        bool hit_v = false;
        if (offset_y != 0) {
            v_dir = (offset_y < 0) ? TOP : BOTTOM;
            uint16_t threshold = get_jump_threshold(output, v_dir);

            if (v_dir == TOP && pos_y + offset_y < MIN_SCREEN_COORD - threshold)
                hit_v = true;
            else if (v_dir == BOTTOM && pos_y + offset_y > MAX_SCREEN_COORD + threshold)
                hit_v = true;
        }

        if (hit_right && has_right_custom)
            return RIGHT;
        if (hit_v)
            return v_dir;
        if (hit_right)
            return RIGHT;
        if (hit_left)
            return LEFT;

        return NONE;
    }

    enum screen_pos_e direction = (offset_x < 0) ? LEFT : RIGHT;

    /* No position offset implies no switch needed. */
    if (offset_x == 0)
        return NONE;

    /* Local switches (virtual desktop changes) have no gap, only cross-output jumps use threshold */
    uint16_t threshold = get_jump_threshold(output, direction);

    if (pos_x + offset_x < MIN_SCREEN_COORD - threshold)
        return LEFT;

    if (pos_x + offset_x > MAX_SCREEN_COORD + threshold)
        return RIGHT;

    return NONE;
}

/* Move mouse coordinate 'position' by 'offset', but don't fall off the screen */
int32_t move_and_keep_on_screen(int position, int offset) {
    /* Lowest we can go is 0 */
    if (position + offset < MIN_SCREEN_COORD)
        return MIN_SCREEN_COORD;

    /* Highest we can go is MAX_SCREEN_COORD */
    else if (position + offset > MAX_SCREEN_COORD)
        return MAX_SCREEN_COORD;

    /* We're still on screen, all good */
    return position + offset;
}

/* Implement basic mouse acceleration based on actual 2D movement magnitude.
   Returns the acceleration factor to apply to both x and y components. */
float calculate_mouse_acceleration_factor(int32_t offset_x, int32_t offset_y) {
    const struct curve {
        int value;
        float factor;
    } acceleration[ACCEL_POINTS] = {
                   // 4 |                                        *
        {2, 1},    //   |                                  *
        {5, 1.1},  // 3 |
        {15, 1.4}, //   |                       *
        {30, 1.9}, // 2 |                *
        {45, 2.6}, //   |        *
        {60, 3.4}, // 1 |  *
        {70, 4.0}, //    -------------------------------------------
    };             //        10    20    30    40    50    60    70

    if (offset_x == 0 && offset_y == 0)
        return 1.0;

    if (!global_state.config.enable_acceleration)
        return 1.0;

    // Calculate the 2D movement magnitude
    const float movement_magnitude = sqrtf((float)(offset_x * offset_x) + (float)(offset_y * offset_y));

    if (movement_magnitude <= acceleration[0].value)
        return acceleration[0].factor;

    if (movement_magnitude >= acceleration[ACCEL_POINTS-1].value)
        return acceleration[ACCEL_POINTS-1].factor;

    const struct curve *lower = NULL;
    const struct curve *upper = NULL;

    for (int i = 0; i < ACCEL_POINTS-1; i++) {
        if (movement_magnitude < acceleration[i + 1].value) {
            lower = &acceleration[i];
            upper = &acceleration[i + 1];
            break;
        }
    }

    // Should never happen, but just in case
    if (lower == NULL || upper == NULL)
        return 1.0;

    const float interpolation_pos = (movement_magnitude - lower->value) /
                                  (upper->value - lower->value);

    return lower->factor + interpolation_pos * (upper->factor - lower->factor);
}

/* Returns LEFT if need to jump left, RIGHT if right, NONE otherwise */
enum screen_pos_e update_mouse_position(device_t *state, mouse_values_t *values) {
    output_t *current    = &state->config.output[state->active_output];
    uint8_t reduce_speed = 0;

    /* Check if we are configured to move slowly */
    if (state->mouse_zoom)
        reduce_speed = MOUSE_ZOOM_SCALING_FACTOR;

    /* Calculate movement */
    float acceleration_factor = calculate_mouse_acceleration_factor(values->move_x, values->move_y);
    int offset_x = round(values->move_x * acceleration_factor * (current->speed_x >> reduce_speed));
    int offset_y = round(values->move_y * acceleration_factor * (current->speed_y >> reduce_speed));

    /* Determine if our upcoming movement would stay within the screen */
    enum screen_pos_e switch_direction = is_screen_switch_needed(
        current, state->pointer_x, offset_x, state->pointer_y, offset_y);

    /* Update movement */
    state->pointer_x = move_and_keep_on_screen(state->pointer_x, offset_x);
    state->pointer_y = move_and_keep_on_screen(state->pointer_y, offset_y);

    /* Update buttons state */
    state->mouse_buttons = values->buttons;

    return switch_direction;
}

/* If we are active output, queue packet to mouse queue, else send them through UART */
void output_mouse_report(mouse_report_t *report, device_t *state) {
    if (CURRENT_BOARD_IS_ACTIVE_OUTPUT) {
        queue_mouse_report(report, state);
        state->last_activity[BOARD_ROLE] = time_us_64();
    } else {
        queue_packet((uint8_t *)report, MOUSE_REPORT_MSG, MOUSE_REPORT_LENGTH);
    }
}

/* Calculate and return coordinate along the shared edge when moving from screen_from to screen_to */
int16_t scale_coordinate(int screen_from, int screen_to, int16_t coord, device_t *state) {
    output_t *from = &state->config.output[screen_from];
    output_t *to   = &state->config.output[screen_to];

    int size_to   = to->border.bottom - to->border.top;
    int size_from = from->border.bottom - from->border.top;

    /* If sizes match or are invalid, return coordinate unchanged */
    if (size_from == size_to || size_from <= 0 || size_to <= 0)
        return coord;

    /* Moving from smaller ==> bigger screen
       coord_a = top + (((bottom - top) * coord_b) / SPAN) */

    if (size_from > size_to) {
        return to->border.top + ((size_to * coord) / MAX_SCREEN_COORD);
    }

    /* Moving from bigger ==> smaller screen
       coord_b = ((coord_a - top) * SPAN) / (bottom - top) */

    if (coord < from->border.top)
        return MIN_SCREEN_COORD;

    if (coord > from->border.bottom)
        return MAX_SCREEN_COORD;

    return ((coord - from->border.top) * MAX_SCREEN_COORD) / size_from;
}

void switch_virtual_desktop_macos(device_t *state, int direction);

static void enter_windows_screen2(device_t *state, int16_t entry_y) {
    /* Clamp Y away from Windows 6px sticky corners, then nudge right across the monitor boundary into screen 2. */
    if (entry_y < 1000)
        entry_y = 1000;
    else if (entry_y > 31000)
        entry_y = 31000;

    mouse_report_t edge_pos = {
        .x       = MAX_SCREEN_COORD,
        .y       = entry_y,
        .mode    = ABSOLUTE,
        .buttons = state->mouse_buttons,
    };
    mouse_report_t step_right = {
        .x       = 50,
        .y       = 0,
        .mode    = RELATIVE,
        .buttons = 0,
    };

    output_mouse_report(&edge_pos, state);
    for (int i = 0; i < 4; i++)
        output_mouse_report(&step_right, state);
}

void switch_to_another_pc(
    device_t *state, output_t *output, int output_to, int direction, uint32_t target_screen) {
    uint8_t *mouse_park_pos = &state->config.output[state->active_output].mouse_park_pos;

    int16_t mouse_y = (*mouse_park_pos == 0) ? MIN_SCREEN_COORD : /* Top */
                      (*mouse_park_pos == 1) ? MAX_SCREEN_COORD : /* Bottom */
                                               state->pointer_y;  /* Previous */

    int16_t mouse_x = (direction == TOP || direction == BOTTOM)
                          ? ((*mouse_park_pos == 3) ? state->pointer_x : MAX_SCREEN_COORD)
                          : MAX_SCREEN_COORD;

    mouse_report_t hidden_pointer = {.y = mouse_y, .x = mouse_x};

    output_mouse_report(&hidden_pointer, state);
    output->screen_index = 1;
    state->relative_mouse = false;
    set_active_output(state, output_to);

    output_t *to = &state->config.output[output_to];

    if (target_screen >= 2) {
        int16_t entry_y = (direction == TOP || direction == BOTTOM)
                              ? ((direction == TOP) ? 31000 : 1000)
                              : scale_coordinate(output->number, output_to, state->pointer_y, state);
        if (entry_y < 1000)
            entry_y = 1000;
        else if (entry_y > 31000)
            entry_y = 31000;

        to->screen_index = 2;
        state->pointer_x = MIN_SCREEN_COORD + (MAX_SCREEN_COORD / 16);
        state->pointer_y = entry_y;

        if (to->os == WINDOWS) {
            enter_windows_screen2(state, entry_y);
            state->relative_mouse = true;
        } else if (to->os == MACOS) {
            switch_virtual_desktop_macos(state, RIGHT);
        }
    } else if (direction == TOP || direction == BOTTOM) {
        to->screen_index = 1;
        state->relative_mouse = false;
        state->pointer_y = (direction == TOP) ? MAX_SCREEN_COORD : MIN_SCREEN_COORD;
        state->pointer_x = scale_coordinate(output->number, output_to, state->pointer_x, state);
    } else {
        to->screen_index = 1;
        state->relative_mouse = false;
        state->pointer_x = (direction == LEFT) ? MAX_SCREEN_COORD : MIN_SCREEN_COORD;
        state->pointer_y = scale_coordinate(output->number, output_to, state->pointer_y, state);
    }

    /* Relative-only output: pin the real cursor to the entry edge so it appears and stays in sync */
    if (state->config.output[output_to].os == CHROMEOS) {
        mouse_report_t pin_to_edge = {.mode = RELATIVE};
        if (direction == TOP || direction == BOTTOM)
            pin_to_edge.y = (direction == TOP) ? MAX_SCREEN_COORD : -MAX_SCREEN_COORD;
        else
            pin_to_edge.x = (direction == LEFT) ? MAX_SCREEN_COORD : -MAX_SCREEN_COORD;

        output_mouse_report(&pin_to_edge, state);
    }
}

void switch_virtual_desktop_macos(device_t *state, int direction) {
    /*
     * Fix for MACOS: Before sending new absolute report setting X to 0:
     * 1. Move the cursor to the edge of the screen directly in the middle to handle screens
     *    of different heights
     * 2. Send relative mouse movement one or two pixels in the direction of movement to get
     *    the cursor onto the next screen
     */
    mouse_report_t edge_position = {
        .x = (direction == LEFT) ? MIN_SCREEN_COORD : MAX_SCREEN_COORD,
        .y = MAX_SCREEN_COORD / 2,
        .mode = ABSOLUTE,
        .buttons = state->mouse_buttons,
    };

    uint16_t move = (direction == LEFT) ? -MACOS_SWITCH_MOVE_X : MACOS_SWITCH_MOVE_X;
    mouse_report_t move_relative_one = {
        .x = move,
        .mode = RELATIVE,
        /* Force buttons to 0 for relative movement to avoid duplicating the button 
           press state, which would leave the relative HID mouse permanently stuck 
           down if the user is dragging an item while switching desktops. */
        .buttons = 0,
    };

    output_mouse_report(&edge_position, state);

    /* Once doesn't seem reliable enough, do it a few times */
    for (int i = 0; i < MACOS_SWITCH_MOVE_COUNT; i++)
        output_mouse_report(&move_relative_one, state);
}

void switch_virtual_desktop(device_t *state, output_t *output, int new_index, int direction) {
    switch (output->os) {
        case MACOS:
            switch_virtual_desktop_macos(state, direction);
            break;

        case WINDOWS:
            /* TODO: Switch to relative-only if index > 1, but keep tabs to switch back */
            state->relative_mouse = (new_index > 1);
            break;

        case LINUX:
        case ANDROID:
        case CHROMEOS:
        case OTHER:
            /* Linux should treat all desktops as a single virtual screen, so you should leave
            screen_count at 1 and it should just work */
            break;
    }

    state->pointer_x       = (direction == RIGHT) ? MIN_SCREEN_COORD : MAX_SCREEN_COORD;
    output->screen_index = new_index;
}

/*                               BORDER
                                   |
       .---------.    .---------.  |  .---------.    .---------.    .---------.
      ||    B2   ||  ||    B1   || | ||    A1   ||  ||    A2   ||  ||    A3   ||   (output, index)
      ||  extra  ||  ||   main  || | ||   main  ||  ||  extra  ||  ||  extra  ||   (main or extra)
       '---------'    '---------'  |  '---------'    '---------'    '---------'
          )___(          )___(     |     )___(          )___(          )___(
*/
void do_screen_switch(device_t *state, int direction) {
    output_t *output = &state->config.output[state->active_output];

    /* No switching allowed if explicitly disabled or in gaming mode */
    if (state->switch_lock || state->gaming_mode)
        return;

    if (direction == RIGHT) {
        int target_out = 0;
        uint32_t target_screen = 1;
        if (get_custom_right_edge_target(output, &target_out, &target_screen)) {
            if (target_out != (int)state->active_output) {
                if (state->mouse_buttons)
                    return;
                switch_to_another_pc(state, output, target_out, RIGHT, target_screen);
            } else {
                switch_virtual_desktop(state, output, target_screen, RIGHT);
            }
            return;
        }
    }

    if (is_vertical_layout(output)) {
        if (direction == TOP || direction == BOTTOM) {
            if (output->pos != direction) {
                if (state->mouse_buttons)
                    return;
                switch_to_another_pc(state, output, 1 - state->active_output, direction, 1);
            }
            return;
        }

        if (direction == RIGHT && output->screen_index < output->screen_count)
            switch_virtual_desktop(state, output, output->screen_index + 1, direction);
        else if (direction == LEFT && output->screen_index > 1)
            switch_virtual_desktop(state, output, output->screen_index - 1, direction);
        return;
    }

    /* We want to jump in the direction of the other computer */
    if (output->pos != direction) {
        if (output->screen_index == 1) { /* We are at the border -> switch outputs */
            /* No switching allowed if mouse button is held. Should only apply to the border! */
            if (state->mouse_buttons)
                return;

            switch_to_another_pc(state, output, 1 - state->active_output, direction, 1);
        }
        /* If here, this output has multiple desktops and we are not on the main one */
        else
            switch_virtual_desktop(state, output, output->screen_index - 1, direction);
    }

    /* We want to jump away from the other computer, only possible if there is another screen to jump to */
    else if (output->screen_index < output->screen_count)
        switch_virtual_desktop(state, output, output->screen_index + 1, direction);
}

static inline bool extract_value(bool uses_id, int32_t *dst, report_val_t *src, uint8_t *raw_report, int len) {
    /* If HID Report ID is used, the report is prefixed by the report ID so we have to move by 1 byte */
    if (uses_id && (*raw_report++ != src->report_id))
        return false;

    *dst = get_report_value(raw_report, len, src);
    return true;
}

void extract_report_values(uint8_t *raw_report, int len, device_t *state, mouse_values_t *values, hid_interface_t *iface) {
    /* Interpret values depending on the current protocol used. */
    if (iface->protocol == HID_PROTOCOL_BOOT) {
        hid_mouse_report_t *mouse_report = (hid_mouse_report_t *)raw_report;

        values->move_x  = mouse_report->x;
        values->move_y  = mouse_report->y;
        values->wheel   = mouse_report->wheel;
        values->pan     = mouse_report->pan;
        values->buttons = mouse_report->buttons;
        return;
    }
    mouse_t *mouse = &iface->mouse;
    bool uses_id = iface->uses_report_id;

    extract_value(uses_id, &values->move_x, &mouse->move_x, raw_report, len);
    extract_value(uses_id, &values->move_y, &mouse->move_y, raw_report, len);
    extract_value(uses_id, &values->wheel, &mouse->wheel, raw_report, len);
    extract_value(uses_id, &values->pan, &mouse->pan, raw_report, len);

    if (!extract_value(uses_id, &values->buttons, &mouse->buttons, raw_report, len)) {
        values->buttons = state->mouse_buttons;
    }
}

mouse_report_t create_mouse_report(device_t *state, mouse_values_t *values) {
    mouse_report_t mouse_report = {
        .buttons = values->buttons,
        .x       = state->pointer_x,
        .y       = state->pointer_y,
        .wheel   = values->wheel,
        .pan     = values->pan,
        .mode    = ABSOLUTE,
    };

    /* Relative for Windows multiple desktops, gaming mode, and ChromeOS */
    if (state->relative_mouse || state->gaming_mode
        || state->config.output[state->active_output].os == CHROMEOS) {
        mouse_report.x = values->move_x;
        mouse_report.y = values->move_y;
        mouse_report.mode = RELATIVE;
    }

    return mouse_report;
}

void process_mouse_report(uint8_t *raw_report, int len, uint8_t itf, hid_interface_t *iface) {
    mouse_values_t values = {0};
    device_t *state = &global_state;

    /* Interpret the mouse HID report, extract and save values we need. */
    extract_report_values(raw_report, len, state, &values, iface);

    /* If nothing changed, don't send a report. This prevents composite keyboards
       (e.g. QMK) that expose a mouse HID interface from generating spurious
       absolute position reports when they send zero-movement mouse reports during
       keyboard events. */
    if (values.move_x == 0 && values.move_y == 0 &&
        values.wheel == 0 && values.pan == 0 &&
        values.buttons == state->mouse_buttons) {
        return;
    }

    /* Calculate and update mouse pointer movement. */
    enum screen_pos_e switch_direction = update_mouse_position(state, &values);

    /* Create the report for the output PC based on the updated values */
    mouse_report_t report = create_mouse_report(state, &values);

    /* Move the mouse, depending where the output is supposed to go */
    output_mouse_report(&report, state);

    /* We use the mouse to switch outputs, if switch_direction is LEFT or RIGHT */
    if (switch_direction != NONE)
        do_screen_switch(state, switch_direction);
}

/* ==================================================== *
 * Mouse Queue Section
 * ==================================================== */

void process_mouse_queue_task(device_t *state) {
    mouse_report_t report = {0};

    /* We need to be connected to the host to send messages */
    if (!state->tud_connected)
        return;

    /* Peek first, if there is anything there... */
    if (!queue_try_peek(&state->mouse_queue, &report))
        return;

    /* If we are suspended, let's wake the host up */
    if (tud_suspended())
        tud_remote_wakeup();

    /* Ensure both HID endpoints are ready so ABS + REL reports stay in exact order */
    if (!tud_hid_n_ready(ITF_NUM_HID) || !tud_hid_n_ready(ITF_NUM_HID_REL_M))
        return;

    /* If the interface is configured as a keyboard in boot protocol, discard mouse data. */
    if (report.mode == ABSOLUTE && tud_hid_n_get_protocol(ITF_NUM_HID) == HID_PROTOCOL_BOOT) {
        queue_try_remove(&state->mouse_queue, &report);
        return;
    }

    /* Try sending it to the host, if it's successful */
    bool succeeded
        = tud_mouse_report(report.mode, report.buttons, report.x, report.y, report.wheel, report.pan);

    /* ... then we can remove it from the queue */
    if (succeeded)
        queue_try_remove(&state->mouse_queue, &report);
}

void queue_mouse_report(mouse_report_t *report, device_t *state) {
    /* It wouldn't be fun to queue up a bunch of messages and then dump them all on host */
    if (!state->tud_connected)
        return;

    queue_try_add(&state->mouse_queue, report);
}
