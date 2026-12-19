--Agniranga Ashva
Duel.LoadScript("agniranga.lua")
local s,id=GetID()
function s.initial_effect(c)
	Agniranga.AddSelfSummon(c,id,function(e,tp)
		return Duel.IsExistingMatchingCard(aux.FaceupFilter(Card.IsSetCard,SET_AGNIRANGA_PAWN),tp,LOCATION_MZONE,0,1,nil)
	end)
	--Jump a Pawn to any zone of their back row, capturing the card there
	local e2=Effect.CreateEffect(c)
	e2:SetDescription(aux.Stringid(id,1))
	e2:SetCategory(CATEGORY_DESTROY)
	e2:SetType(EFFECT_TYPE_SINGLE+EFFECT_TYPE_TRIGGER_O)
	e2:SetProperty(EFFECT_FLAG_DELAY+EFFECT_FLAG_CARD_TARGET)
	e2:SetCountLimit(1,{id,1})
	e2:SetTarget(Agniranga.CaptureJumpTarget)
	e2:SetOperation(Agniranga.CaptureJumpOperation)
	Agniranga.AddSummonTrigger(c,e2)
	--If sent to the GY as Synchro Material: Special Summon 1 "Agniranga Pawn" from your Deck
	Agniranga.AddSynchroMaterialTrigger(c,id,2,CATEGORY_SPECIAL_SUMMON,s.sptg,s.spop)
end
function s.sptg(e,tp,eg,ep,ev,re,r,rp,chk)
	if chk==0 then return Duel.GetLocationCount(tp,LOCATION_MZONE)>0
		and Duel.IsExistingMatchingCard(Agniranga.PawnSummonFilter,tp,LOCATION_DECK,0,1,nil,e,tp) end
	Duel.SetOperationInfo(0,CATEGORY_SPECIAL_SUMMON,nil,1,tp,LOCATION_DECK)
end
function s.spop(e,tp,eg,ep,ev,re,r,rp)
	if Duel.GetLocationCount(tp,LOCATION_MZONE)<=0 then return end
	Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_SPSUMMON)
	local g=Duel.SelectMatchingCard(tp,Agniranga.PawnSummonFilter,tp,LOCATION_DECK,0,1,1,nil,e,tp)
	if #g>0 then Duel.SpecialSummon(g,0,tp,tp,false,false,POS_FACEUP) end
end
s.listed_series={SET_AGNIRANGA_PAWN}
