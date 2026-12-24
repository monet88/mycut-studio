import angryFaceUrl from "../../assets/stickers/angry_face.webp";
import butterflyUrl from "../../assets/stickers/butterfly.webp";
import cameraFlashUrl from "../../assets/stickers/camera_flash.webp";
import catFaceUrl from "../../assets/stickers/cat_face.webp";
import clapperBoardUrl from "../../assets/stickers/clapper_board.webp";
import clappingHandsUrl from "../../assets/stickers/clapping_hands.webp";
import confettiBallUrl from "../../assets/stickers/confetti_ball.webp";
import crossMarkUrl from "../../assets/stickers/cross_mark.webp";
import crownUrl from "../../assets/stickers/crown.webp";
import dogFaceUrl from "../../assets/stickers/dog_face.webp";
import explodingHeadUrl from "../../assets/stickers/exploding_head.webp";
import faceTearsJoyUrl from "../../assets/stickers/face_tears_joy.webp";
import fireUrl from "../../assets/stickers/fire.webp";
import foldedHandsUrl from "../../assets/stickers/folded_hands.webp";
import gemStoneUrl from "../../assets/stickers/gem_stone.webp";
import glowingStarUrl from "../../assets/stickers/glowing_star.webp";
import hundredPointsUrl from "../../assets/stickers/hundred_points.webp";
import loudlyCryingUrl from "../../assets/stickers/loudly_crying.webp";
import megaphoneUrl from "../../assets/stickers/megaphone.webp";
import moneyWingsUrl from "../../assets/stickers/money_wings.webp";
import musicalNotesUrl from "../../assets/stickers/musical_notes.webp";
import partyPopperUrl from "../../assets/stickers/party_popper.webp";
import partyingFaceUrl from "../../assets/stickers/partying_face.webp";
import pleadingFaceUrl from "../../assets/stickers/pleading_face.webp";
import pointingDownUrl from "../../assets/stickers/pointing_down.webp";
import pointingRightUrl from "../../assets/stickers/pointing_right.webp";
import rainbowUrl from "../../assets/stickers/rainbow.webp";
import redHeartUrl from "../../assets/stickers/red_heart.webp";
import ribbonUrl from "../../assets/stickers/ribbon.webp";
import rocketUrl from "../../assets/stickers/rocket.webp";
import smilingHeartEyesUrl from "../../assets/stickers/smiling_heart_eyes.webp";
import smilingHeartsUrl from "../../assets/stickers/smiling_hearts.webp";
import smilingSunglassesUrl from "../../assets/stickers/smiling_sunglasses.webp";
import sparklesUrl from "../../assets/stickers/sparkles.webp";
import starStruckUrl from "../../assets/stickers/star_struck.webp";
import sunUrl from "../../assets/stickers/sun.webp";
import thinkingFaceUrl from "../../assets/stickers/thinking_face.webp";
import thumbsUpUrl from "../../assets/stickers/thumbs_up.webp";
import trophyUrl from "../../assets/stickers/trophy.webp";
import victoryHandUrl from "../../assets/stickers/victory_hand.webp";
import winkingFaceUrl from "../../assets/stickers/winking_face.webp";
import wrappedGiftUrl from "../../assets/stickers/wrapped_gift.webp";
import type { CatalogItem } from "./types";

interface BuiltinStickerSeed {
  id: string;
  name: string;
  category: string;
  url: string;
  trending?: boolean;
}

const BUILTIN_STICKER_SEEDS: readonly BuiltinStickerSeed[] = [
  { id: "red_heart", name: "Red Heart", category: "social", url: redHeartUrl, trending: true },
  { id: "fire", name: "Fire", category: "sparkles", url: fireUrl, trending: true },
  { id: "sparkles", name: "Sparkles", category: "sparkles", url: sparklesUrl, trending: true },
  { id: "face_tears_joy", name: "Tears of Joy", category: "emoji", url: faceTearsJoyUrl, trending: true },
  { id: "thumbs_up", name: "Thumbs Up", category: "social", url: thumbsUpUrl, trending: true },
  { id: "party_popper", name: "Party Popper", category: "sparkles", url: partyPopperUrl, trending: true },
  { id: "star_struck", name: "Star Struck", category: "emoji", url: starStruckUrl, trending: true },
  { id: "hundred_points", name: "100 Points", category: "badges", url: hundredPointsUrl, trending: true },
  { id: "rocket", name: "Rocket", category: "badges", url: rocketUrl, trending: true },
  { id: "crown", name: "Crown", category: "badges", url: crownUrl, trending: true },
  { id: "pointing_right", name: "Pointing Right", category: "arrows", url: pointingRightUrl, trending: true },
  { id: "pointing_down", name: "Pointing Down", category: "arrows", url: pointingDownUrl },
  { id: "musical_notes", name: "Musical Notes", category: "music", url: musicalNotesUrl, trending: true },
  { id: "angry_face", name: "Angry Face", category: "emoji", url: angryFaceUrl },
  { id: "butterfly", name: "Butterfly", category: "sparkles", url: butterflyUrl },
  { id: "camera_flash", name: "Camera Flash", category: "vlog", url: cameraFlashUrl },
  { id: "cat_face", name: "Cat Face", category: "emoji", url: catFaceUrl },
  { id: "clapper_board", name: "Clapper Board", category: "vlog", url: clapperBoardUrl },
  { id: "clapping_hands", name: "Clapping Hands", category: "social", url: clappingHandsUrl },
  { id: "confetti_ball", name: "Confetti Ball", category: "sparkles", url: confettiBallUrl },
  { id: "cross_mark", name: "Cross Mark", category: "badges", url: crossMarkUrl },
  { id: "dog_face", name: "Dog Face", category: "emoji", url: dogFaceUrl },
  { id: "exploding_head", name: "Exploding Head", category: "emoji", url: explodingHeadUrl },
  { id: "folded_hands", name: "Folded Hands", category: "social", url: foldedHandsUrl },
  { id: "gem_stone", name: "Gem Stone", category: "badges", url: gemStoneUrl },
  { id: "glowing_star", name: "Glowing Star", category: "sparkles", url: glowingStarUrl },
  { id: "loudly_crying", name: "Loudly Crying", category: "emoji", url: loudlyCryingUrl },
  { id: "megaphone", name: "Megaphone", category: "vlog", url: megaphoneUrl },
  { id: "money_wings", name: "Money Wings", category: "badges", url: moneyWingsUrl },
  { id: "partying_face", name: "Partying Face", category: "emoji", url: partyingFaceUrl },
  { id: "pleading_face", name: "Pleading Face", category: "emoji", url: pleadingFaceUrl },
  { id: "rainbow", name: "Rainbow", category: "sparkles", url: rainbowUrl },
  { id: "ribbon", name: "Ribbon", category: "badges", url: ribbonUrl },
  { id: "smiling_heart_eyes", name: "Heart Eyes", category: "emoji", url: smilingHeartEyesUrl },
  { id: "smiling_hearts", name: "Smiling Hearts", category: "emoji", url: smilingHeartsUrl },
  { id: "smiling_sunglasses", name: "Cool Sunglasses", category: "emoji", url: smilingSunglassesUrl },
  { id: "sun", name: "Sun", category: "sparkles", url: sunUrl },
  { id: "thinking_face", name: "Thinking Face", category: "vlog", url: thinkingFaceUrl },
  { id: "trophy", name: "Trophy", category: "badges", url: trophyUrl },
  { id: "victory_hand", name: "Victory Hand", category: "social", url: victoryHandUrl },
  { id: "winking_face", name: "Winking Face", category: "emoji", url: winkingFaceUrl },
  { id: "wrapped_gift", name: "Wrapped Gift", category: "badges", url: wrappedGiftUrl },
];

export const BUILTIN_STICKERS: readonly CatalogItem[] = BUILTIN_STICKER_SEEDS.map((seed) => ({
  id: seed.id,
  name: seed.name,
  category: seed.category,
  url: seed.url,
  thumbnailUrl: seed.url,
  isLocal: true,
  kind: "image",
  trending: seed.trending,
}));
