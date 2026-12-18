import reference from './continuous-hall-reference.json';
import type {RegistryItem} from './model';

export const continuousHallLobby:RegistryItem={
  id:'continuous-hall-lobby',name:'Continuous Hall Lobby · Study 110',variants:[reference.variant],
  A:{entry:'continuousHallStudy10.ts#continuousHallPoses',statements:[
    'Use the saved 14-letter L/U row from Lobby Proof Study 110. Seat the row on the ground floor and raise its final letter to level two.'
  ],parameters:{preferredFeet:9,checkpoint:reference.lobbyStudyId,sourceCount:reference.sourceCount},
    bindings:[{category:'A',sourceFile:'src/components/continuousHallStudy10.ts',sha256:'d45e7fd7313c532b8d3181c1f916cf2e033c1c6a8e58cc37a3e30cb629a6877f'}]},
  B:{entry:'source-lobby-envelope.cjs#buildContinuousStories',statements:[
    'Join the letter footprints into a one-story hall. Only the final letter generates the tower above the 10 ft roof.'
  ],parameters:{wallThicknessFeet:.5,platformThicknessFeet:.75,storyHeightFeet:10,fieldHeightFeet:20,architectureStudyId:reference.id},
    bindings:[{category:'B',sourceFile:'scripts/source-lobby-envelope.cjs',sha256:'7790f73f9326b37a21ab898da9defb300ab2e2da9c8b093bd6c5bf2d18c0a195'}]},
  evidence:[reference]
};
