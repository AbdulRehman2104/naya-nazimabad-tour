/*
 * ============================================================
 *  NAYA NAZIMABAD IT PARK — TOUR DATA (Outside + Ground Floor + 1st Floor)
 *  This is the ONLY file you normally need to edit.
 * ============================================================
 *
 *  floors (called "parks" below)  →  places (one 360° photo each)  →  arrows / info points
 *
 *  FLOOR fields:  id, lift (button text: G, 1, 2 ...) or mark (a sign instead of a letter), name, subtitle, picture (id of the place shown on the home screen, otherwise the first), firstScene, scenes
 *                 A floor with  scenes: []  shows "Coming soon".
 *  PLACE fields:  id, title, image (packed photo .js), thumb, start { yaw, pitch, hfov }, hotspots
 *                 limit: [left, right]   optional: how far the visitor may turn, for a photo with a person behind the camera
 *                 landing: true          optional: a place on the stairs, half a floor above its own floor
 *                 outdoor: true          optional: a place outside the building
 *                 night: "<place id>"    optional: the same spot photographed at night. The Day / Night button changes between the two
 *                 nightNear: "<place id>"  optional: no night photo here, the button goes to this one close by
 *  ARROW:         { type: "link", to: "<place id>", yaw: 90, pitch: -8, label: "Library" }
 *                 Arrows lie flat on the floor. For a door add  mount: "wall".
 *                 The sign on it follows the label (Stairs, Library, Reception ...). To choose it yourself add
 *                 icon: "stairs" (or door, forward, gate, computer, sofa, book, moon, sun ... see SIGNS in tour.js).
 *                 then: "<place id>"     optional: do not stop there, walk straight on to this next place
 *                 stay: true             optional: the walk ends there; the picture stands still until the visitor moves it
 *  INFO POINT:    { type: "info", yaw: -40, pitch: 2, title: "...", text: "..." }
 *
 *  Photos:           photos.json says which camera photo belongs to which place. Run  python make-photos.py,
 *                    then  python make-phone.py,  then  node build.mjs  (one-file tour) or  node build-web.mjs  (website).
 *  Find yaw/pitch:   open the tour with ?edit at the end of the address,
 *                    click the spot, press "Copy arrow".
 */

window.TOUR_DATA = {
  title: "Naya Nazimabad IT Park — Virtual Tour",
  brandName: "Saylani IT",
  logo: "img/logo-saylani-it.png",  // Saylani IT Training logo (white wordmark, for dark backgrounds)
  accent: "blue",                  // the one accent colour of the whole tour: "blue" or "green"
  nadirPatch: 13,                  // paints the floor over the tripod at the bottom of each photo (0 = off)

  kiosk: {
    eyebrow: "Saylani IT · Karachi",
    title: "Naya Nazimabad IT Park",
    subtitle: "Turn the building, choose a floor and walk through it in 360°.",
    buildingSign: "img/sign-saylani.png",  // the logo on the wall of the 3D building
    homeScene: "o-plaza",          // photo behind the home screen
    // places the guided tour stops at, in this order (leave out to visit every place)
    tour: [
      "o-road", "o-plaza", "o-entrance", "o-entrance-night",
      "g-reception", "g-waiting", "g-auditorium", "g-stage", "g-garden", "g-office-corridor", "g-principal", "g-lab-area", "g-lab-1", "g-lab-2", "g-lab-3", "g-iqbal-wall",
      "1f-gallery", "1f-library", "1f-podcast-room", "1f-conference", "1f-lab-area", "1f-lab-1", "1f-lab-2", "1f-lab-3"
    ],
    idleSeconds: 90                // back to the home screen after this many seconds without a touch
  },

  defaultPark: "outside",

  parks: [
    {
      id: "outside",
      mark: "gate",                // a sign instead of a letter on the buttons
      name: "Outside",
      subtitle: "Main entrance · day & night",
      picture: "o-entrance",
      firstScene: "o-plaza",
      scenes: [
        {
          id: "o-road",
          title: "Road View",
          image: "photos/o-road.jpg?v=188a5c8c",
          thumb: "thumbs/o-road.jpg?v=a43562fa",
          night: "o-road-night",
          outdoor: true,
          limit: [-116, 160],         // turn only this far (the photographers stand behind)
          start: { yaw: -4, pitch: 6, hfov: 95 },
          hotspots: [
            { type: "link", to: "o-front-gate", yaw: 0, pitch: -7, label: "Front Gate", targetYaw: 2 },
            { type: "info", yaw: -28, pitch: 20, title: "Naya Nazimabad IT Park", text: "The sign on the building reads: Saylani Sardar Yaseen Malik IT and Vocational Park.\nGround floor: reception, auditorium, offices, labs\n1st floor: library, conference room, labs" },
            { type: "info", yaw: 40, pitch: 22, title: "Jama Masjid", text: "The mosque right beside the IT park." }
          ]
        },
        {
          id: "o-front-gate",
          title: "Front Gate",
          image: "photos/o-front-gate.jpg?v=915644ba",
          thumb: "thumbs/o-front-gate.jpg?v=aa9aa690",
          nightNear: "o-plaza-night",
          outdoor: true,
          limit: [-111, 118],
          start: { yaw: -4, pitch: 9, hfov: 105 },
          hotspots: [
            { type: "link", to: "o-plaza", yaw: 11, pitch: -11, icon: "forward", label: "Plaza", targetYaw: -4 },
            { type: "link", to: "o-road", yaw: -92, pitch: -9, icon: "road", label: "Road View", targetYaw: -4 }
          ]
        },
        {
          id: "o-plaza",
          title: "Plaza",
          image: "photos/o-plaza.jpg?v=f71765b6",
          thumb: "thumbs/o-plaza.jpg?v=0e7c382e",
          night: "o-plaza-night",
          outdoor: true,
          limit: [-112, 118],
          start: { yaw: -4, pitch: 14, hfov: 110 },
          hotspots: [
            { type: "link", to: "o-entrance", yaw: -4, pitch: -9, label: "Main Entrance", targetYaw: 2 },
            { type: "link", to: "o-gate-2", yaw: -42, pitch: -5, mount: "wall", label: "Gate 2", targetYaw: 0 },
            { type: "link", to: "o-front-gate", yaw: -92, pitch: -14, label: "Front Gate", targetYaw: 4 },
            { type: "info", yaw: 88, pitch: 24, title: "Jama Masjid", text: "The mosque right beside the IT park." }
          ]
        },
        {
          id: "o-entrance",
          title: "Main Entrance",
          image: "photos/o-entrance.jpg?v=d9df059f",
          thumb: "thumbs/o-entrance.jpg?v=6b4e8ddb",
          night: "o-entrance-night",
          outdoor: true,
          limit: [-116, 119],
          start: { yaw: 2, pitch: 12, hfov: 110 },
          hotspots: [
            { type: "link", to: "o-main-door", then: "g-reception", yaw: -7, pitch: -9, icon: "reception", label: "Main Reception", targetYaw: 0 },
            { type: "link", to: "o-plaza", yaw: -96, pitch: -12, icon: "forward", label: "Plaza", targetYaw: -4 },
            { type: "info", yaw: 27, pitch: 6, title: "#SAYLANI IT", text: "The blue letters in front of the main entrance." }
          ]
        },
        {
          id: "o-main-door",
          title: "Main Door",
          image: "photos/o-main-door.jpg?v=d728568a",
          thumb: "thumbs/o-main-door.jpg?v=fe74a9de",
          nightNear: "o-entrance-night",
          outdoor: true,
          limit: [-119, 124],
          start: { yaw: 0, pitch: 6, hfov: 100 },
          hotspots: [
            { type: "link", to: "g-reception", stay: true, yaw: -1, pitch: -8, mount: "wall", label: "Main Reception", targetYaw: -58 },
            { type: "link", to: "o-entrance", yaw: -100, pitch: -18, icon: "forward", label: "Main Entrance", targetYaw: 2 }
          ]
        },
        {
          id: "o-gate-2",
          title: "Gate 2",
          image: "photos/o-gate-2.jpg?v=0e7b94f7",
          thumb: "thumbs/o-gate-2.jpg?v=5ac6f7e8",
          nightNear: "o-plaza-night",
          outdoor: true,
          start: { yaw: 0, pitch: 4, hfov: 105 },
          hotspots: [
            { type: "link", to: "g-waiting", yaw: 2, pitch: -10, mount: "wall", label: "Waiting Area", targetYaw: 60 },
            { type: "link", to: "o-entrance", yaw: 83, pitch: -11, label: "Main Entrance", targetYaw: 40 },
            { type: "link", to: "o-plaza", yaw: 130, pitch: -13, icon: "forward", label: "Plaza", targetYaw: -4 }
          ]
        },
        {
          id: "o-road-night",
          title: "Road View at Night",
          image: "photos/o-road-night.jpg?v=4164346f",
          thumb: "thumbs/o-road-night.jpg?v=0e049d3f",
          outdoor: true,
          limit: [-121, 117],
          start: { yaw: -6, pitch: 5, hfov: 95 },
          hotspots: [
            { type: "link", to: "o-plaza-night", yaw: -3, pitch: -8, icon: "forward", label: "Plaza", targetYaw: -4 }
          ]
        },
        {
          id: "o-plaza-night",
          title: "Plaza at Night",
          image: "photos/o-plaza-night.jpg?v=ad42050c",
          thumb: "thumbs/o-plaza-night.jpg?v=dc78aae9",
          outdoor: true,
          start: { yaw: -6, pitch: 12, hfov: 105 },
          hotspots: [
            { type: "link", to: "o-entrance-night", yaw: -5, pitch: -9, label: "Main Entrance", targetYaw: 2 },
            { type: "link", to: "o-road-night", yaw: 170, pitch: -8, icon: "road", label: "Road View", targetYaw: -6 }
          ]
        },
        {
          id: "o-entrance-night",
          title: "Main Entrance at Night",
          image: "photos/o-entrance-night.jpg?v=474a01fa",
          thumb: "thumbs/o-entrance-night.jpg?v=12099305",
          outdoor: true,
          start: { yaw: 2, pitch: 10, hfov: 110 },
          hotspots: [
            { type: "link", to: "g-reception", stay: true, yaw: -5, pitch: -2, mount: "wall", label: "Main Reception", targetYaw: -58 },
            { type: "link", to: "o-plaza-night", yaw: -150, pitch: -13, icon: "forward", label: "Plaza", targetYaw: -6 }
          ]
        }
      ]
    },
    {
      id: "ground-floor",
      lift: "G",                  // label on the floor button
      name: "Ground Floor",
      subtitle: "Reception · Auditorium · Labs",
      firstScene: "g-reception",
      scenes: [
        {
          id: "g-reception",
          title: "Main Reception",
          image: "photos/g-reception.jpg?v=91bb278b",
          thumb: "thumbs/g-reception.jpg?v=b219f79d",
          start: { yaw: -14, pitch: 0, hfov: 105 },
          hotspots: [
            { type: "link", to: "g-waiting", yaw: -84, pitch: -5, mount: "wall", label: "Waiting Area", targetYaw: 0 },
            { type: "link", to: "g-garden", yaw: 33, pitch: -14, label: "Indoor Garden & Stairs", targetYaw: 0 },
            { type: "link", to: "g-corridor", yaw: 80, pitch: -16, label: "Corridor to the Labs", targetYaw: 6 },
            { type: "link", to: "o-main-door", yaw: 156, pitch: -4, mount: "wall", icon: "gate", label: "Main Door", targetYaw: 60 },
            { type: "info", yaw: -58, pitch: 14, title: "Reception", text: "The front desk of the IT park. Visitors and new students start here." }
          ]
        },
        {
          id: "g-garden",
          title: "Indoor Garden & Stairs",
          image: "photos/g-garden.jpg?v=611910da",
          thumb: "thumbs/g-garden.jpg?v=7826ce38",
          start: { yaw: 6, pitch: 0, hfov: 105 },
          hotspots: [
            { type: "link", to: "g-stairs", yaw: -27, pitch: -8, mount: "wall", label: "Stairs to 1st Floor", targetYaw: 0 },
            { type: "link", to: "g-waiting", yaw: -127, pitch: -6, mount: "wall", label: "Waiting Area", targetYaw: 0 },
            { type: "link", to: "g-corridor", yaw: 138, pitch: -9, label: "Corridor to the Labs", targetYaw: 6 },
            { type: "link", to: "g-reception", yaw: 180, pitch: -24, label: "Main Reception", targetYaw: -60 }
          ]
        },
        {
          id: "g-waiting",
          title: "Waiting Area",
          image: "photos/g-waiting.jpg?v=0093d5fc",
          thumb: "thumbs/g-waiting.jpg?v=6e7a5550",
          start: { yaw: 0, pitch: 4, hfov: 105 },
          hotspots: [
            { type: "link", to: "g-auditorium-doors", yaw: 44, pitch: -14, label: "Auditorium", targetYaw: 0 },
            { type: "link", to: "o-gate-2", yaw: -72, pitch: -3, mount: "wall", label: "Gate 2", targetYaw: 130 },
            { type: "link", to: "g-reception", yaw: 163, pitch: -9, mount: "wall", label: "Main Reception", targetYaw: 40 },
            { type: "info", yaw: 128, pitch: 20, title: "Vision", text: "The words on the wall: a strong team can take any crazy vision and turn it into reality." }
          ]
        },
        {
          id: "g-auditorium-doors",
          title: "Auditorium Entrance",
          image: "photos/g-auditorium-doors.jpg?v=6e3b4e0f",
          thumb: "thumbs/g-auditorium-doors.jpg?v=3fe3c54b",
          start: { yaw: 0, pitch: 2, hfov: 105 },
          hotspots: [
            { type: "link", to: "g-auditorium", yaw: 21, pitch: -7, mount: "wall", label: "Auditorium", targetYaw: 0 },
            { type: "link", to: "o-gate-2", yaw: -100, pitch: -2, mount: "wall", label: "Gate 2", targetYaw: 130 },
            { type: "link", to: "g-waiting", yaw: 127, pitch: -18, label: "Waiting Area", targetYaw: 150 }
          ]
        },
        {
          id: "g-auditorium",
          title: "Auditorium",
          image: "photos/g-auditorium.jpg?v=8e13ad64",
          thumb: "thumbs/g-auditorium.jpg?v=519878e7",
          start: { yaw: 0, pitch: 2, hfov: 105 },
          hotspots: [
            { type: "link", to: "g-stage", yaw: 0, pitch: -23, icon: "screen", label: "Stage", targetYaw: 0 },
            { type: "link", to: "g-auditorium-doors", yaw: 169, pitch: 12, mount: "wall", icon: "door", label: "Auditorium Entrance", targetYaw: 170 },
            { type: "info", yaw: -46, pitch: 14, title: "Auditorium", text: "Stepped seating, a wide stage and a big screen for seminars, orientations and ceremonies." }
          ]
        },
        {
          id: "g-stage",
          title: "Stage",
          image: "photos/g-stage.jpg?v=f5bc73c7",
          thumb: "thumbs/g-stage.jpg?v=84f94d13",
          start: { yaw: 0, pitch: 4, hfov: 110 },
          hotspots: [
            { type: "link", to: "g-auditorium", yaw: 180, pitch: -8, icon: "screen", label: "Auditorium Seats", targetYaw: 180 }
          ]
        },
        {
          id: "g-corridor",
          title: "Corridor Entrance",
          image: "photos/g-corridor.jpg?v=baa1d4a1",
          thumb: "thumbs/g-corridor.jpg?v=fbc25b5b",
          start: { yaw: 10, pitch: 2, hfov: 105 },
          hotspots: [
            { type: "link", to: "g-office-corridor", yaw: 0, pitch: -13, icon: "forward", label: "Offices & Labs", targetYaw: 0 },
            { type: "link", to: "g-reception", yaw: 168, pitch: -15, label: "Main Reception", targetYaw: -60 },
            { type: "link", to: "g-garden", yaw: -92, pitch: -13, label: "Indoor Garden & Stairs", targetYaw: 0 },
            { type: "link", to: "o-main-door", yaw: 122, pitch: -5, mount: "wall", icon: "gate", label: "Main Door", targetYaw: 60 },
            { type: "info", yaw: 57, pitch: 32, title: "Directory", text: "Classroom 01\nClassroom 02\nAuditorium" }
          ]
        },
        {
          id: "g-office-corridor",
          title: "Office Corridor",
          image: "photos/g-office-corridor.jpg?v=0dc40030",
          thumb: "thumbs/g-office-corridor.jpg?v=c06636f4",
          start: { yaw: -40, pitch: 0, hfov: 105 },
          hotspots: [
            { type: "link", to: "g-offices", yaw: -91, pitch: -16, label: "Offices", targetYaw: -4 },
            { type: "link", to: "g-lab-area", yaw: 0, pitch: -12, label: "Labs", targetYaw: 40 },
            { type: "link", to: "g-corridor", yaw: 180, pitch: -12, label: "Main Reception", targetYaw: 160 },
            { type: "info", yaw: 32, pitch: 24, title: "Words on the wall", text: "The corridor is lined with verses of Allama Iqbal on knowledge and selfhood, in Urdu and English." }
          ]
        },
        {
          id: "g-offices",
          title: "Offices",
          image: "photos/g-offices.jpg?v=f645d462",
          thumb: "thumbs/g-offices.jpg?v=1f0d11e1",
          start: { yaw: -4, pitch: 0, hfov: 105 },
          hotspots: [
            { type: "link", to: "g-principal", yaw: 7, pitch: 0, mount: "wall", label: "Principal Room", targetYaw: 150 },
            { type: "link", to: "g-staff", yaw: -16, pitch: 0, mount: "wall", label: "Staff Room", targetYaw: -60 },
            { type: "link", to: "g-admin", yaw: -92, pitch: -8, mount: "wall", label: "Admin Room", targetYaw: -40 },
            { type: "link", to: "g-office-corridor", yaw: 178, pitch: -18, label: "Office Corridor", targetYaw: 40 }
          ]
        },
        {
          id: "g-principal",
          title: "Principal Room",
          image: "photos/g-principal.jpg?v=adad6d2e",
          thumb: "thumbs/g-principal.jpg?v=06913e42",
          start: { yaw: 160, pitch: -6, hfov: 105 },
          hotspots: [
            { type: "link", to: "g-offices", yaw: -64, pitch: -4, mount: "wall", label: "Offices", targetYaw: 180 }
          ]
        },
        {
          id: "g-staff",
          title: "Staff Room",
          image: "photos/g-staff.jpg?v=8489d991",
          thumb: "thumbs/g-staff.jpg?v=147ce9a8",
          start: { yaw: -30, pitch: -4, hfov: 105 },
          hotspots: [
            { type: "link", to: "g-offices", yaw: 14, pitch: -2, mount: "wall", label: "Offices", targetYaw: 180 }
          ]
        },
        {
          id: "g-admin",
          title: "Admin Room",
          image: "photos/g-admin.jpg?v=27478714",
          thumb: "thumbs/g-admin.jpg?v=bd7a5b20",
          start: { yaw: 20, pitch: -6, hfov: 105 },
          hotspots: [
            { type: "link", to: "g-offices", yaw: 120, pitch: -2, mount: "wall", label: "Offices", targetYaw: 90 }
          ]
        },
        {
          id: "g-lab-area",
          title: "Lab Area",
          image: "photos/g-lab-area.jpg?v=2debeb98",
          thumb: "thumbs/g-lab-area.jpg?v=b0061239",
          start: { yaw: -80, pitch: 0, hfov: 105 },
          hotspots: [
            { type: "link", to: "g-lab-1-door", yaw: 118, pitch: -22, icon: "computer", label: "Lab 1", targetYaw: 0 },
            { type: "link", to: "g-lab-2-door", yaw: 52, pitch: -22, icon: "computer", label: "Lab 2", targetYaw: 0 },
            { type: "link", to: "g-lab-3-door", yaw: 2, pitch: -13, icon: "forward", label: "Lab 3 & Exit", targetYaw: 40 },
            { type: "link", to: "g-office-corridor", yaw: 180, pitch: -12, label: "Office Corridor", targetYaw: 180 },
            { type: "info", yaw: -90, pitch: 2, title: "Study nook", text: "Green seats by the window, right in front of the labs." }
          ]
        },
        {
          id: "g-lab-1-door",
          title: "Lab 1 Entrance",
          image: "photos/g-lab-1-door.jpg?v=62462349",
          thumb: "thumbs/g-lab-1-door.jpg?v=d7ef7c3b",
          start: { yaw: 0, pitch: 0, hfov: 105 },
          hotspots: [
            { type: "link", to: "g-lab-1", yaw: 2, pitch: -10, mount: "wall", label: "Lab 1", targetYaw: 20 },
            { type: "link", to: "g-lab-2-door", yaw: -72, pitch: -18, icon: "computer", label: "Lab 2", targetYaw: 0 },
            { type: "link", to: "g-office-corridor", yaw: 90, pitch: -13, label: "Office Corridor", targetYaw: 180 },
            { type: "link", to: "g-lab-area", yaw: 178, pitch: -20, icon: "sofa", label: "Lab Area", targetYaw: -90 }
          ]
        },
        {
          id: "g-lab-1",
          title: "Lab 1",
          image: "photos/g-lab-1.jpg?v=4e2549af",
          thumb: "thumbs/g-lab-1.jpg?v=9f444a09",
          start: { yaw: 10, pitch: -6, hfov: 105 },
          hotspots: [
            { type: "link", to: "g-lab-1-door", yaw: -36, pitch: 3, mount: "wall", label: "Lab 1 Entrance", targetYaw: 180 }
          ]
        },
        {
          id: "g-lab-2-door",
          title: "Lab 2 Entrance",
          image: "photos/g-lab-2-door.jpg?v=e2c42c39",
          thumb: "thumbs/g-lab-2-door.jpg?v=531b3288",
          start: { yaw: 0, pitch: 0, hfov: 105 },
          hotspots: [
            { type: "link", to: "g-lab-2", yaw: 0, pitch: -10, mount: "wall", label: "Lab 2", targetYaw: -40 },
            { type: "link", to: "g-lab-3-door", yaw: -92, pitch: -14, icon: "forward", label: "Lab 3 & Exit", targetYaw: 20 },
            { type: "link", to: "g-lab-1-door", yaw: 70, pitch: -18, icon: "computer", label: "Lab 1", targetYaw: 0 },
            { type: "link", to: "g-lab-area", yaw: 160, pitch: -20, icon: "sofa", label: "Lab Area", targetYaw: -90 }
          ]
        },
        {
          id: "g-lab-2",
          title: "Lab 2",
          image: "photos/g-lab-2.jpg?v=a96da107",
          thumb: "thumbs/g-lab-2.jpg?v=8c9b987a",
          start: { yaw: -40, pitch: -6, hfov: 105 },
          hotspots: [
            { type: "link", to: "g-lab-2-door", yaw: 36, pitch: 5, mount: "wall", label: "Lab 2 Entrance", targetYaw: 180 },
            { type: "info", yaw: -58, pitch: 12, title: "Lab 2", text: "Computer lab with a workstation at every seat." }
          ]
        },
        {
          id: "g-lab-3-door",
          title: "Lab 3 Entrance",
          image: "photos/g-lab-3-door.jpg?v=9972fa5b",
          thumb: "thumbs/g-lab-3-door.jpg?v=9b7dfded",
          start: { yaw: 10, pitch: 0, hfov: 105 },
          hotspots: [
            { type: "link", to: "g-lab-3", yaw: 0, pitch: -8, mount: "wall", label: "Lab 3", targetYaw: 60 },
            { type: "link", to: "g-iqbal-wall", yaw: 88, pitch: -13, icon: "forward", label: "Iqbal Wall & Exit", targetYaw: 30 },
            { type: "link", to: "g-lab-area", yaw: -86, pitch: -13, icon: "sofa", label: "Labs 1 & 2", targetYaw: 120 }
          ]
        },
        {
          id: "g-lab-3",
          title: "Lab 3",
          image: "photos/g-lab-3.jpg?v=637197bc",
          thumb: "thumbs/g-lab-3.jpg?v=ba9ab114",
          start: { yaw: 60, pitch: -6, hfov: 105 },
          hotspots: [
            { type: "link", to: "g-lab-3-door", yaw: -42, pitch: 5, mount: "wall", label: "Lab 3 Entrance", targetYaw: 180 }
          ]
        },
        {
          id: "g-iqbal-wall",
          title: "Iqbal Wall",
          image: "photos/g-iqbal-wall.jpg?v=959e33e2",
          thumb: "thumbs/g-iqbal-wall.jpg?v=ecbea719",
          start: { yaw: 50, pitch: 4, hfov: 105 },
          hotspots: [
            { type: "link", to: "g-exit", yaw: 0, pitch: -16, icon: "exit", label: "Exit & Washrooms", targetYaw: 50 },
            { type: "link", to: "g-lab-3-door", yaw: 180, pitch: -12, icon: "computer", label: "Labs", targetYaw: -60 },
            { type: "info", yaw: 96, pitch: -10, title: "Allama Iqbal", text: "Knowledge is safeguarded by selfhood; without selfhood, knowledge loses its power." }
          ]
        },
        {
          id: "g-exit",
          title: "Exit & Washrooms",
          image: "photos/g-exit.jpg?v=e57f876c",
          thumb: "thumbs/g-exit.jpg?v=08322c7f",
          start: { yaw: 40, pitch: 0, hfov: 105 },
          hotspots: [
            { type: "link", to: "g-iqbal-wall", yaw: 116, pitch: -17, icon: "forward", label: "Corridor to the Labs", targetYaw: 180 },
            { type: "link", to: "1f-exit", yaw: -86, pitch: 0, mount: "wall", label: "Back Stairs to 1st Floor", targetYaw: 120 },
            { type: "info", yaw: -7, pitch: 6, title: "Washrooms", text: "The washrooms of the ground floor." },
            { type: "info", yaw: 91, pitch: 20, title: "Exit", text: "Second way out of the building, at the end of the corridor." }
          ]
        },
        {
          id: "g-stairs",
          title: "Stairs",
          image: "photos/g-stairs.jpg?v=bd062e8a",
          thumb: "thumbs/g-stairs.jpg?v=75765116",
          landing: true,
          start: { yaw: 14, pitch: 0, hfov: 105 },
          hotspots: [
            { type: "link", to: "g-stairs-top", yaw: -14, pitch: -4, mount: "wall", icon: "stairs", label: "Up to 1st Floor", targetYaw: 10 },
            { type: "link", to: "g-garden", yaw: 86, pitch: -26, mount: "wall", icon: "stairs", label: "Ground Floor", targetYaw: 90 }
          ]
        },
        {
          id: "g-stairs-top",
          title: "Upper Stairs",
          image: "photos/g-stairs-top.jpg?v=55cef6c0",
          thumb: "thumbs/g-stairs-top.jpg?v=fad6eead",
          landing: true,
          start: { yaw: 20, pitch: 2, hfov: 105 },
          hotspots: [
            { type: "link", to: "1f-gallery", yaw: -4, pitch: 6, mount: "wall", icon: "stairs", label: "1st Floor", targetYaw: 40 },
            { type: "link", to: "g-stairs", yaw: 104, pitch: -30, mount: "wall", icon: "stairs", label: "Down to Ground Floor", targetYaw: 60 }
          ]
        }
      ]
    },
    {
      id: "first-floor",
      lift: "1",                  // label on the floor button
      name: "1st Floor",
      subtitle: "Library · Conference · Labs",
      picture: "1f-library",
      firstScene: "1f-gallery",
      scenes: [
        {
          id: "1f-gallery",
          title: "Gallery",
          image: "photos/1f-gallery.jpg?v=641817ca",
          thumb: "thumbs/1f-gallery.jpg?v=6db31da2",
          start: { yaw: 70, pitch: -10, hfov: 105 },
          hotspots: [
            { type: "link", to: "1f-corridor", yaw: -18, pitch: -14, label: "Corridor", targetYaw: 0 },
            { type: "link", to: "1f-meeting-room", yaw: -133, pitch: -2, mount: "wall", label: "Meeting Room", targetYaw: 80 },
            { type: "link", to: "g-stairs-top", yaw: 178, pitch: -12, mount: "wall", label: "Stairs to Ground Floor", targetYaw: 90 },
            { type: "info", yaw: 86, pitch: 6, title: "Gallery", text: "From here you look down on the main reception of the ground floor." }
          ]
        },
        {
          id: "1f-meeting-room",
          title: "Meeting Room",
          image: "photos/1f-meeting-room.jpg?v=3af9377a",
          thumb: "thumbs/1f-meeting-room.jpg?v=0c1317d1",
          start: { yaw: 60, pitch: -8, hfov: 105 },
          hotspots: [
            { type: "link", to: "1f-gallery", yaw: -56, pitch: -4, mount: "wall", label: "Gallery", targetYaw: 60 }
          ]
        },
        {
          id: "1f-corridor",
          title: "Corridor Entrance",
          image: "photos/1f-corridor.jpg?v=d45340de",
          thumb: "thumbs/1f-corridor.jpg?v=4911dbc1",
          start: { yaw: -6, pitch: 0, hfov: 105 },
          hotspots: [
            { type: "link", to: "1f-library-door", yaw: -2, pitch: -14, icon: "book", label: "Library & Labs", targetYaw: -40 },
            { type: "link", to: "1f-gallery", yaw: -104, pitch: -15, icon: "stairs", label: "Gallery & Stairs", targetYaw: 140 }
          ]
        },
        {
          id: "1f-library-door",
          title: "Library Entrance",
          image: "photos/1f-library-door.jpg?v=f953a59b",
          thumb: "thumbs/1f-library-door.jpg?v=1811ee22",
          start: { yaw: -60, pitch: 0, hfov: 105 },
          hotspots: [
            { type: "link", to: "1f-library", yaw: -90, pitch: -8, mount: "wall", label: "Library", targetYaw: -20 },
            { type: "link", to: "1f-conference-door", yaw: 2, pitch: -13, icon: "forward", label: "Conference Room & Labs", targetYaw: -50 },
            { type: "link", to: "1f-corridor", yaw: 178, pitch: -13, icon: "stairs", label: "Gallery & Stairs", targetYaw: -140 }
          ]
        },
        {
          id: "1f-library",
          title: "Library",
          image: "photos/1f-library.jpg?v=1e3d4d43",
          thumb: "thumbs/1f-library.jpg?v=cfb96baa",
          start: { yaw: 6, pitch: -4, hfov: 105 },
          hotspots: [
            { type: "link", to: "1f-podcast-room", yaw: -93, pitch: -4, mount: "wall", label: "Podcast Room", targetYaw: -10 },
            { type: "link", to: "1f-library-door", yaw: 93, pitch: -4, mount: "wall", label: "Corridor", targetYaw: 0 },
            { type: "info", yaw: 0, pitch: 12, title: "Library", text: "Lit wooden shelves on every wall and a table to sit and read." }
          ]
        },
        {
          id: "1f-podcast-room",
          title: "Podcast Room",
          image: "photos/1f-podcast-room.jpg?v=d928c4e6",
          thumb: "thumbs/1f-podcast-room.jpg?v=6aec2b2f",
          start: { yaw: 0, pitch: -4, hfov: 105 },
          hotspots: [
            { type: "link", to: "1f-library", yaw: 137, pitch: -2, mount: "wall", label: "Library", targetYaw: 40 }
          ]
        },
        {
          id: "1f-conference-door",
          title: "Conference Room Entrance",
          image: "photos/1f-conference-door.jpg?v=5561cd91",
          thumb: "thumbs/1f-conference-door.jpg?v=9075cac4",
          start: { yaw: -60, pitch: 0, hfov: 105 },
          hotspots: [
            { type: "link", to: "1f-conference", yaw: -95, pitch: -8, mount: "wall", label: "Conference Room", targetYaw: 20 },
            { type: "link", to: "1f-lab-area", yaw: 0, pitch: -13, label: "Labs", targetYaw: 40 },
            { type: "link", to: "1f-library-door", yaw: -178, pitch: -13, label: "Library", targetYaw: -130 }
          ]
        },
        {
          id: "1f-conference",
          title: "Conference Room",
          image: "photos/1f-conference.jpg?v=9d51860a",
          thumb: "thumbs/1f-conference.jpg?v=707695cd",
          start: { yaw: 40, pitch: -6, hfov: 105 },
          hotspots: [
            { type: "link", to: "1f-conference-door", yaw: 126, pitch: 2, mount: "wall", label: "Corridor", targetYaw: 0 }
          ]
        },
        {
          id: "1f-lab-area",
          title: "Lab Area",
          image: "photos/1f-lab-area.jpg?v=2b71eb83",
          thumb: "thumbs/1f-lab-area.jpg?v=109659b8",
          start: { yaw: -70, pitch: 0, hfov: 105 },
          hotspots: [
            { type: "link", to: "1f-lab-1-door", yaw: 92, pitch: -24, icon: "computer", label: "Lab 1", targetYaw: 0 },
            { type: "link", to: "1f-lab-2-door", yaw: 28, pitch: -19, icon: "computer", label: "Lab 2", targetYaw: 0 },
            { type: "link", to: "1f-lab-3-door", yaw: -4, pitch: -12, icon: "forward", label: "Lab 3 & Exit", targetYaw: 40 },
            { type: "link", to: "1f-conference-door", yaw: 178, pitch: -13, label: "Conference Room & Library", targetYaw: -130 }
          ]
        },
        {
          id: "1f-lab-1-door",
          title: "Lab 1 Entrance",
          image: "photos/1f-lab-1-door.jpg?v=7ac943cf",
          thumb: "thumbs/1f-lab-1-door.jpg?v=091ba86a",
          start: { yaw: 0, pitch: 0, hfov: 105 },
          hotspots: [
            { type: "link", to: "1f-lab-1", yaw: 0, pitch: -9, mount: "wall", label: "Lab 1", targetYaw: -40 },
            { type: "link", to: "1f-lab-2-door", yaw: -70, pitch: -18, icon: "computer", label: "Lab 2", targetYaw: 0 },
            { type: "link", to: "1f-conference-door", yaw: 87, pitch: -13, label: "Conference Room & Library", targetYaw: -130 },
            { type: "link", to: "1f-lab-area", yaw: 178, pitch: -22, icon: "sofa", label: "Lab Area", targetYaw: -70 }
          ]
        },
        {
          id: "1f-lab-1",
          title: "Lab 1",
          image: "photos/1f-lab-1.jpg?v=c2b0bfb6",
          thumb: "thumbs/1f-lab-1.jpg?v=8924eaca",
          start: { yaw: -40, pitch: -6, hfov: 105 },
          hotspots: [
            { type: "link", to: "1f-lab-1-door", yaw: 145, pitch: 6, mount: "wall", label: "Lab 1 Entrance", targetYaw: 180 },
            { type: "info", yaw: 56, pitch: 14, title: "Lab 1", text: "Computer lab with a workstation at every seat." }
          ]
        },
        {
          id: "1f-lab-2-door",
          title: "Lab 2 Entrance",
          image: "photos/1f-lab-2-door.jpg?v=c43b981e",
          thumb: "thumbs/1f-lab-2-door.jpg?v=a45f6ec9",
          start: { yaw: 0, pitch: 0, hfov: 105 },
          hotspots: [
            { type: "link", to: "1f-lab-2", yaw: 0, pitch: -9, mount: "wall", label: "Lab 2", targetYaw: -40 },
            { type: "link", to: "1f-lab-3-door", yaw: -88, pitch: -14, icon: "forward", label: "Lab 3 & Exit", targetYaw: 20 },
            { type: "link", to: "1f-lab-1-door", yaw: 66, pitch: -17, icon: "computer", label: "Lab 1", targetYaw: 0 },
            { type: "link", to: "1f-lab-area", yaw: 178, pitch: -22, icon: "sofa", label: "Lab Area", targetYaw: -70 }
          ]
        },
        {
          id: "1f-lab-2",
          title: "Lab 2",
          image: "photos/1f-lab-2.jpg?v=a947c798",
          thumb: "thumbs/1f-lab-2.jpg?v=e9ecd3a5",
          start: { yaw: -40, pitch: -6, hfov: 105 },
          hotspots: [
            { type: "link", to: "1f-lab-2-door", yaw: 37, pitch: 6, mount: "wall", label: "Lab 2 Entrance", targetYaw: 180 }
          ]
        },
        {
          id: "1f-lab-3-door",
          title: "Lab 3 Entrance",
          image: "photos/1f-lab-3-door.jpg?v=6e34d29c",
          thumb: "thumbs/1f-lab-3-door.jpg?v=1fe0403c",
          start: { yaw: 0, pitch: 0, hfov: 105 },
          hotspots: [
            { type: "link", to: "1f-lab-3", yaw: -2, pitch: -8, mount: "wall", label: "Lab 3", targetYaw: 60 },
            { type: "link", to: "1f-exit", yaw: 91, pitch: -13, icon: "exit", label: "Exit & Washrooms", targetYaw: -40 },
            { type: "link", to: "1f-lab-area", yaw: -88, pitch: -13, icon: "sofa", label: "Labs 1 & 2", targetYaw: 120 }
          ]
        },
        {
          id: "1f-lab-3",
          title: "Lab 3",
          image: "photos/1f-lab-3.jpg?v=30ae8d89",
          thumb: "thumbs/1f-lab-3.jpg?v=7451146e",
          start: { yaw: 60, pitch: -6, hfov: 105 },
          hotspots: [
            { type: "link", to: "1f-lab-3-door", yaw: -43, pitch: 6, mount: "wall", label: "Lab 3 Entrance", targetYaw: 180 }
          ]
        },
        {
          id: "1f-exit",
          title: "Exit & Washrooms",
          image: "photos/1f-exit.jpg?v=00f25740",
          thumb: "thumbs/1f-exit.jpg?v=23a2c79b",
          start: { yaw: -40, pitch: 0, hfov: 105 },
          hotspots: [
            { type: "link", to: "1f-lab-3-door", yaw: 180, pitch: -12, icon: "computer", label: "Labs", targetYaw: -60 },
            { type: "link", to: "g-exit", yaw: -83, pitch: -4, mount: "wall", label: "Back Stairs to Ground Floor", targetYaw: 60 },
            { type: "info", yaw: -52, pitch: 8, title: "Washrooms", text: "The washrooms of the 1st floor." }
          ]
        }
      ]
    }
  ]
};

window.TOUR_HD = {"cols":8,"rows":4,"w":1488,"h":992,"url":"hd/","v":"?v=d83056a8","places":["1f-conference","1f-conference-door","1f-corridor","1f-exit","1f-gallery","1f-lab-1","1f-lab-1-door","1f-lab-2","1f-lab-2-door","1f-lab-3","1f-lab-3-door","1f-lab-area","1f-library","1f-library-door","1f-meeting-room","1f-podcast-room","g-admin","g-auditorium","g-auditorium-doors","g-corridor","g-exit","g-garden","g-iqbal-wall","g-lab-1","g-lab-1-door","g-lab-2","g-lab-2-door","g-lab-3","g-lab-3-door","g-lab-area","g-office-corridor","g-offices","g-principal","g-reception","g-staff","g-stage","g-stairs","g-stairs-top","g-waiting","o-entrance","o-entrance-night","o-front-gate","o-gate-2","o-main-door","o-plaza","o-plaza-night","o-road","o-road-night"]};
if (window.TOUR_LITE) {
  Object.assign(window.TOUR_HD, { cols: 4, rows: 2, url: 'phone/hd/', ext: '.webp' });
  TOUR_DATA.parks.forEach(function (p) { p.scenes.forEach(function (s) { s.image = 'phone/' + s.image; if (s.thumb) s.thumb = 'phone/' + s.thumb; }); });
}
