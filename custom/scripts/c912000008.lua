--Agniranga Ashva
Duel.LoadScript("agniranga.lua")
local s,id=GetID()
function s.initial_effect(c)
	Agniranga.AddSelfSummon(c,id,function(e,tp)
		return Duel.IsExistingMatchingCard(aux.FaceupFilter(Card.IsSetCard,SET_AGNIRANGA_PAWN),tp,LOCATION_MZONE,0,1,nil)
	end)
	--Jump a Pawn to their back row
	local e2=Effect.CreateEffect(c)
	e2:SetDescription(aux.Stringid(id,1))
	e2:SetType(EFFECT_TYPE_SINGLE+EFFECT_TYPE_TRIGGER_O)
	e2:SetProperty(EFFECT_FLAG_DELAY+EFFECT_FLAG_CARD_TARGET)
	e2:SetCountLimit(1,{id,1})
	e2:SetTarget(Agniranga.JumpTarget)
	e2:SetOperation(Agniranga.JumpOperation)
	Agniranga.AddSummonTrigger(c,e2)
end
s.listed_series={SET_AGNIRANGA_PAWN}
