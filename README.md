# Hostel LAN Help

**Live:** https://shivam.is-a.dev/hostel-lan-help/

Plain-language fixes for hostel and campus network problems, written for students.

## Guides

### [Hostel LAN connected but no internet? Fix it with a static IP](https://shivam.is-a.dev/hostel-lan-help/static-ip/)

Your laptop shows connected to the hostel Ethernet, but nothing loads, and its IP address starts with `192.168`. Someone's router is plugged in the wrong way and is acting as a **rogue DHCP server**. The guide walks you through seven steps:

1. **Check** that this is the problem: Windows, macOS, Linux, Android and iPhone.
2. **Find** your hostel's real settings. The settings helper checks them, suggests an address and fills in every command with your numbers. Nothing is prefilled, because every hostel, block and wing can use a different network.
3. **Make sure** nobody else is using the address.
4. **Set** the static IP, in the settings screen or with a one-line command.
5. **Check** that it works, with a short troubleshooting table.
6. **Report** the rogue router, using a ready-to-send message for hostel IT.
7. **Switch back** to automatic later, once it's gone.

The steps work as a checklist: one step is open at a time, finished steps are ticked, and a progress bar along the top shows how far you are.

Below the guide, an interactive walkthrough shows *why* it works. Packets move through the wall jacks, patch panel and switch. Click any packet to open it layer by layer, down to the raw bytes, with real checksums.

## Layout

```
index.html               hub: lists the guides
static-ip/index.html     static IP guide and interactive walkthrough
static-ip/netcalc.js     IPv4 checks for the settings helper (unit-tested)
static-ip/guide.js       device switcher, helper, copy buttons, admin message
assets/                  favicon and social preview images
404.html, sitemap.xml
scripts/check.mjs        pre-deploy checks
```

To add a guide: create a new folder with an `index.html`, add a card to the hub, add the URL to `sitemap.xml` and to `PAGES` in `scripts/check.mjs`.

## Run locally

Static files only, with no build step and no dependencies.

```sh
python3 -m http.server 8000
# open http://localhost:8000/
node scripts/check.mjs
```

## Deploy

Every push to `main` runs `.github/workflows/pages.yml`:

1. It runs `scripts/check.mjs`, which checks:
   - every page's scripts parse
   - titles and descriptions are in range
   - canonical URLs, preview images and structured data are present
   - internal links and anchors resolve
   - the settings-helper unit tests pass
2. It publishes only the public files to GitHub Pages.

## Accuracy notes

The walkthrough's topology and addresses (`10.20.30.x`, `192.168.0.x`) are illustrative. Real hostels may have several switches, VLANs or a DHCP relay. MAC addresses, transaction IDs and timestamps in the packet inspector are examples; the field layout, lengths and checksums are real.
