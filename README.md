# adapter-drawer

Find out which old power adapter is safe to use with which device.

![adapter-drawer showing which of four adapters is safe for each device](screenshot.png)

Use it here: https://thinuda-git.github.io/adapter-drawer/

Most homes have a drawer full of black plastic adapters. The wrong one can destroy a device in a second, even when the plug fits. Copy what the labels say, and the table shows every device against every adapter: yes, check, or no. Choose any answer to see the reasons.

It compares:

- the voltage, which must match
- the current, which must be the same or higher
- DC or AC
- which way round the plug is wired
- the size of the plug

"Yes" only appears when every fact is known and fits. If something is missing it says "check" and tells you what to look for.

## How to use it

Open the link above. You can type a whole line such as `OUTPUT: 12V 1.5A` and the boxes fill in. The list is kept in your own browser, and you can print it, save it as a file, or open it on another computer. To use it offline, download this repository and double-click `index.html`.

## What it cannot do

- It covers round plugs and older USB plugs. USB-C chargers and devices agree on the voltage by themselves, so they are left out.
- It trusts the label. It cannot know that an adapter is faulty, so never use one that is cracked, buzzing, very hot or has a damaged cable.
- Voltages within 5% count as a match, so 19 V and 19.5 V laptop chargers are treated as the same.

## For developers

No dependencies and no build step. `core.js` has the rules and the label reader. Run the tests with `node --test` (written for Node 24). They check every combination of a large set of devices and adapters, to make sure that no unsafe pair ever gets a "yes".

## Licence

[MIT](LICENSE)
