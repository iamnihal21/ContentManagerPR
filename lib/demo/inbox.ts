import type { InboxVideo } from "@/lib/inbox";

/** Three sample deliveries from the PropShort Studio project, for the demo inbox and home page. */
export const demoInbox: InboxVideo[] = [
  {
    id: "v1", title: "₹271 crore ka penthouse: andar kya hai?", look: 2, seconds: 74, score: 94, screens: 31, longest: 2.9, voiceTakes: 1, arrived: "Today, 9:42 AM", brand: "ps",
    poster: { scene: "towers", sky: ["#1a1035", "#06030d"], accent: "#ffd34d", number: "₹271 Cr", caption: "Ek ghar. ₹271 crore.", lines: ["Ek ghar. ₹271 crore.", "Lekin asli sawaal yeh hai…", "is keemat mein milta kya hai?", "Comment LINK"] },
    confirm: ["The buyer's name is left out of the video and captions", "Price per square foot is rounded to the nearest thousand"],
    claims: [["Sale price of the apartment", "ET Realty · 2 days ago"], ["Carpet area and floor", "Registration papers via ET Realty"], ["Stamp duty paid", "Same report"], ["Earlier record deal in the area", "Mint · last year"]],
    posts: {
      instagram: "🏙️ ₹271 crore mein ek ghar? Haan, sach mein.\nMumbai ke ek penthouse ki deal ne naya record bana diya.\nIs keemat mein har square foot ek chhoti car jitna mehenga hai.\nAap itne paise se ghar lete ya 50 flats?\n👉 Comment \"LINK\" aur hum aapko PropShort app bhejenge.\n\n#RealEstate #PropertyNews #LuxuryHomes #Mumbai #Penthouse #PropShort",
      youtube: { title: "₹271 crore ka ghar: is keemat mein kya milta hai?", description: "Mumbai ki ek penthouse deal ne naya record banaya.\nHar square foot ki keemat dekh kar aap chaunk jayenge.\nAap is paise se kya kharidte?\n#Shorts #RealEstate #LuxuryHomes" },
      linkedin: "One apartment. ₹271 crore.\n\n• A Mumbai penthouse just set a new benchmark for luxury housing.\n• The price per square foot is now far above the city's premium average.\n• Ultra-luxury demand keeps rising even as mid-segment sales slow.\n\nWhat this means: India's top-end market is moving on its own cycle, driven by wealth creation, not by home loan rates.\n\nIs ultra-luxury a real asset class in India now, or a few headline deals?\n\n#RealEstate #LuxuryRealEstate #Mumbai #IndiaGrowth",
      x: "₹271 crore for one apartment. A Mumbai penthouse just set a new record, and the price per sq ft is far above the premium average. Smart asset or status symbol? #RealEstate",
      threads: "₹271 crore. Ek ghar ke liye. 🏙️\nMumbai mein ek penthouse ne naya record bana diya.\nAap is paise se ghar lete ya poora building? 😄 #RealEstate",
    },
  },
  {
    id: "v2", title: "Dholera semiconductor plant: plots ka kya hoga?", look: 1, seconds: 81, score: 91, screens: 35, longest: 3.0, voiceTakes: 2, arrived: "Today, 8:15 AM", brand: "ps",
    poster: { scene: "map", sky: ["#06283d", "#021018"], accent: "#5ee0a8", number: "Dholera", caption: "Gujarat ka next big bet?", lines: ["Gujarat ka next big bet?", "Plant aa raha hai…", "lekin plot kharidne se pehle", "yeh 3 baatein jaan lo"] },
    confirm: ["One voice retake was used: the first take said \"Dholera\" wrongly", "Plot price range is from one research report only"],
    claims: [["Plant investment approved", "PIB · 5 days ago"], ["Expected jobs", "State government release"], ["Plot price range near the SIR", "ANAROCK report · this quarter"]],
    posts: {
      instagram: "🏭 Dholera mein chip plant. Aapke plot ka kya?\nGujarat mein semiconductor plant ko manzoori mil gayi hai.\nIsse aas paas ki zameen ki demand badh sakti hai, lekin har plot safe nahi.\nAap Dholera mein invest karenge?\n👉 Comment \"LINK\" aur hum aapko PropShort app bhejenge.\n\n#RealEstate #Dholera #Gujarat #Semiconductor #LandInvestment #PropertyNews",
      youtube: { title: "Dholera chip plant: plot lene se pehle yeh dekho", description: "Gujarat mein semiconductor plant ko manzoori mili.\nZameen ki demand badh sakti hai, lekin risk bhi hai.\nAap invest karenge?\n#Shorts #Dholera #RealEstate" },
      linkedin: "A semiconductor plant is coming to Dholera.\n\n• The project has received approval, with large investment and jobs expected.\n• Land demand near the special investment region could rise.\n• Not every plot is in the planned zone: title and zoning checks matter.\n\nWhat this means: infrastructure creates value, but only inside the plan.\n\nWould you invest in land around new industrial corridors?\n\n#RealEstate #Gujarat #Dholera #Semiconductors",
      x: "A semiconductor plant is coming to Dholera. Land demand nearby could rise, but not every plot is inside the planned zone. Would you buy land here? #Dholera #RealEstate",
      threads: "Dholera mein chip plant aa raha hai. 🏭\nZameen ka rate badhega? Shayad. Lekin plot ka zone pehle check karo.\nAap invest karoge? #Dholera",
    },
  },
  {
    id: "v3", title: "Ahmedabad mein NRI ghar kyun le rahe hain?", look: 3, seconds: 68, score: 88, screens: 29, longest: 2.8, voiceTakes: 1, arrived: "Yesterday, 6:05 PM", brand: "ps",
    poster: { scene: "towers", sky: ["#3b1d0b", "#0d0603"], accent: "#ffb36b", number: "NRI", caption: "Videsh mein kamaai, Ahmedabad mein ghar", lines: ["Videsh mein kamaai,", "Ahmedabad mein ghar.", "Lekin kyun?", "Comment LINK"] },
    confirm: ["Rubric 88 / 100: delivered below 90 after 3 fix rounds", "Biggest problem: the map scene at 0:31 is too dark"],
    claims: [["NRI share of sales in the city", "Knight Frank · this quarter"], ["Rupee vs dollar movement", "RBI reference rate"]],
    posts: {
      instagram: "✈️ Videsh mein kamaai, Ahmedabad mein ghar.\nShehar mein NRI buyers ka hissa badh raha hai.\nRupee aur rent dono unke favour mein kaam kar rahe hain.\nAapke ghar mein koi NRI hai jo ghar dhoondh raha hai?\n👉 Comment \"LINK\" aur hum aapko PropShort app bhejenge.\n\n#RealEstate #NRI #Ahmedabad #Gujarat #PropertyNews",
      youtube: { title: "NRI Ahmedabad mein ghar kyun le rahe hain?", description: "NRI buyers ka hissa badh raha hai.\nRupee aur rent ka faayda samjho.\n#Shorts #NRI #Ahmedabad" },
      linkedin: "More NRIs are buying homes in Ahmedabad.\n\n• Their share of city sales is rising this quarter.\n• Currency movement makes Indian homes cheaper for them.\n• Rental demand near business districts supports the case.\n\nWhat this means: Tier-1.5 cities are now on the global Indian's shortlist.\n\nIs your city seeing the same NRI interest?\n\n#RealEstate #NRI #Ahmedabad",
      x: "NRIs are buying more homes in Ahmedabad: currency and rental demand both help. Is your city seeing the same? #NRI #RealEstate",
      threads: "Videsh mein kamaai, Ahmedabad mein ghar. ✈️\nNRI buyers ka hissa badh raha hai.\nAapke shehar mein bhi? #NRI",
    },
  },
];
